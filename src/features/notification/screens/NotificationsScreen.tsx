import { router, useFocusEffect, type Href } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useAuth } from '@/features/auth/hooks/useAuth';
import { activeFilterCount, setFilterFields, useListFilters } from '@/features/list/utils/filters';
import { FilterSheet } from '@/features/list/components/FilterSheet';
import { BackHeader } from '@/shared/components/BackHeader';
import { BackStackProvider } from '@/shared/navigation/BackStack';
import { NetworkError } from '@/shared/api/errors';
import { List } from '@/shared/components/List';
import { SEARCH_DELAY, useDebounced } from '@/shared/hooks/useDebounced';
import { useI18n } from '@/shared/i18n/I18nContext';
import { ThemedText } from '@/shared/theme/components/themed-text';
import { ThemedView } from '@/shared/theme/components/themed-view';
import { useTheme } from '@/shared/theme/hooks/use-theme';
import { MaxContentWidth, Spacing } from '@/shared/theme/theme';

import { useNotifications } from '../hooks/useNotifications';
import type { AppNotification } from '../types';
import { APP_LINK, NotificationText } from '../components/NotificationText';
import { NotificationType } from '../components/NotificationType';
import { NOTIFICATION_CARD_MAX, plainText, truncate } from '../utils/preview';

/**
 * L'onglet « Notifications » (décision 2026-11-19-contrat-centre-notifications) : la
 * plus récente en tête, par pages ; les non lues mises en avant. Une recherche (nom
 * de qui agit, titre du logement) et des filtres (logement, statut du logement)
 * la restreignent (décision 2026-11-20-filtres-notifications). Toucher une
 * notification la marque lue et ouvre sa page (`/notifications/[id]`) ; les
 * passages liés de son texte (le nom d'un membre, de l'offre) ouvrent le leur . Rechargée à chaque retour sur l'onglet.
 */
/** Le nom de la liste dans le magasin des filtres (`/filters/notifications`). */
export const NOTIFICATIONS_FILTERS = 'notifications';

/**
 * `back` : ouvert depuis une carte de « Mes logements » (un compteur, « Notifications »), déjà filtré,
 * par-dessus les onglets, avec un en-tête et son bouton retour (décision 2026-11-21-notifications-avec-retour).
 * `filtersName` et `fixedFilter` : une vue à part, ses filtres rangés sous leur propre nom et un filtre servi toujours
 * appliqué (« Notifications » de la barre de « Mes offres », `my_offers`, décision 2026-12-02-barre-mes-offres) ;
 * l'onglet Notifications n'en est pas touché.
 */
export function NotificationsScreen({
  back = false,
  filtersName = NOTIFICATIONS_FILTERS,
  fixedFilter,
}: { back?: boolean; filtersName?: string; fixedFilter?: Record<string, string> } = {}) {
  const { t } = useI18n();
  const { user } = useAuth();
  const theme = useTheme();
  const [searchText, setSearchText] = useState('');
  const search = useDebounced(searchText.trim(), SEARCH_DELAY);
  const filters = useListFilters(filtersName);
  const query = useNotifications(search, fixedFilter ? { ...filters.values, ...fixedFilter } : filters.values);
  const [refreshing, setRefreshing] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const { refetch, refreshCount, markRead } = query;
  const filterFields = query.data?.filters;

  useFocusEffect(
    useCallback(() => {
      void refetch();
      void refreshCount();
    }, [refetch, refreshCount]),
  );

  // Les filtres servis par l'API, pour l'écran des filtres (décision 2026-11-20-filtres-notifications).
  useEffect(() => {
    if (filterFields) {
      setFilterFields(filtersName, filterFields);
    }
  }, [filtersName, filterFields]);

  /** Marque la notification lue et ouvre un écran : sa page, ou un passage lié de son texte. */
  // Par défaut, la conversation de son fil s'il en a une (chantier 2026-12-08-conversations), sinon sa page.
  function open(notification: AppNotification, link: string = notification.open_link ?? `/notifications/${notification.id}`) {
    if (!notification.read) {
      void markRead(notification.id);
    }
    if (APP_LINK.test(link)) {
      router.push(link as Href);
    }
  }

  async function refresh() {
    setRefreshing(true);
    await Promise.all([refetch(), refreshCount()]);
    setRefreshing(false);
  }

  if (query.isPending || (query.isError && !query.data)) {
    return (
      <ThemedView style={styles.center}>
        {query.isPending ? (
          <ActivityIndicator testID="notifications-loading" />
        ) : (
          <>
            <ThemedText themeColor="textSecondary" accessibilityRole="alert">
              {query.error instanceof NetworkError ? t('offline.message') : t('error.unknown')}
            </ThemedText>
            <Pressable accessibilityRole="button" testID="notifications-retry" onPress={() => refetch()}>
              <ThemedText type="linkPrimary">{t('form.retry')}</ThemedText>
            </Pressable>
          </>
        )}
      </ThemedView>
    );
  }

  const items = query.data?.items ?? [];
  const filterCount = activeFilterCount(filters.fields, filters.values);
  const narrowed = search !== '' || filterCount > 0;

  function renderCard(item: AppNotification) {
    // Qui envoie, sauf nous (la copie de sa propre demande n'a pas d'auteur).
    const sender = item.actor && String(item.actor.id) !== String(user?.id) ? item.actor : null;
    const text = sender && item.summary ? item.summary : item.body;
    // Le message, sauf s'il est déjà le texte de la carte (un message à l'éditeur, décision 2026-11-26-carte-message-texte).
    const message = item.message && plainText(item.message) !== plainText(text) ? item.message : null;

    return (
    <Pressable
      testID={`notification-${item.id}`}
      accessibilityRole="button"
      accessibilityLabel={`${item.read ? '' : `${t('notifications.unread')} : `}${item.title}. ${sender ? `${sender.name}, ` : ''}${plainText(text)}${item.message ? `. ${plainText(item.message)}` : ''}`}
      onPress={() => open(item)}
      style={({ pressed }) => [
        styles.item,
        { borderColor: theme.backgroundSelected, backgroundColor: item.read ? theme.background : theme.backgroundElement },
        pressed && styles.pressed,
      ]}>
      <View style={styles.texts}>
        {/* Le type de l'action en gras (« Nouvelle demande », « Demande acceptée », décision
            2026-11-22-notification-par-action) et sa pastille. Puis le nom de qui envoie ; le texte ; son message en
            italique gris, sur une ligne ; la date. Toucher ailleurs ouvre le détail (décision
            2026-11-22-carte-notification-type-auteur-message-date). */}
        {/* La pastille du statut de nouveau, en haut à droite, sur la ligne du type (décisions
            2026-11-20-statut-en-haut-a-droite et 2026-11-26-carte-notification-statut) : le statut réel d'une demande,
            celui d'un partenaire ; rien pour un message. */}
        <NotificationType type={item.title} tag={item.tag} testID={`notification-${item.id}`} />
        {/* Le nom de qui envoie, sauf si c'est nous, avant le texte : il ouvre sa page (décisions
            2026-11-22-carte-notification-lien-expediteur et 2026-11-26-carte-expediteur-avant-texte). */}
        {/* Sans page (« Administrateur », un compte du back-office) : un texte, pas un lien ; toucher ouvre la carte
            (décision 2026-12-04-acteur-sans-lien). */}
        {sender && (
          <ThemedText
            type="smallBold"
            accessibilityRole={sender.link ? 'link' : undefined}
            onPress={sender.link ? () => open(item, sender.link) : undefined}
            style={[styles.sender, sender.link ? { color: theme.primary } : null]}
            testID={`notification-${item.id}-actor`}>
            {sender.name}
          </ThemedText>
        )}
        {/* Le texte de la notification, après le type (décision 2026-11-22-carte-notification-texte) :
            sans le nom de qui envoie quand il est affiché au-dessus ; le nom du logement, et du membre, ouvrent leur page (décision
            2026-11-22-lien-nom-logement). */}
        <NotificationText
          body={text}
          links={item.text_links ?? []}
          onLink={(link) => open(item, link)}
          // Tronqué, quel que soit le type (décision 2026-11-26-cartes-notifications-tronquees) : la page montre tout.
          maxLength={NOTIFICATION_CARD_MAX}
          testID={`notification-${item.id}-text`}
        />
        {message && (
          <ThemedText type="small" themeColor="textSecondary" numberOfLines={1} style={styles.message} testID={`notification-${item.id}-message`}>
            {truncate(plainText(message), NOTIFICATION_CARD_MAX)}
          </ThemedText>
        )}
        {/* La date, après le message, alignée à droite. */}
        <ThemedText type="small" themeColor="textSecondary" style={styles.date} testID={`notification-${item.id}-date`}>
          {/* Dite en temps relatif par le serveur (décision 2026-11-25-dates-formatees-serveur). */}
          {item.date}
        </ThemedText>
        {item.links.map((link, index) => (
          <Pressable
            key={link.link}
            accessibilityRole="link"
            testID={`notification-${item.id}-link-${index}`}
            hitSlop={Spacing.one}
            onPress={() => open(item, link.link)}
            style={styles.link}>
            <ThemedText type="linkPrimary">{link.label}</ThemedText>
          </Pressable>
        ))}
      </View>
    </Pressable>
    );
  }

  const list = (
      <View style={[styles.content, styles.list]}>
        <List
          testID="notifications-list"
          items={items}
          keyExtractor={(item) => item.id}
          renderItem={renderCard}
          hasMore={query.hasNextPage}
          onLoadMore={() => query.fetchNextPage()}
          loadingMore={query.isFetchingNextPage}
          loadingMoreLabel={t('list.loading')}
          refreshing={refreshing}
          onRefresh={() => void refresh()}
          empty={narrowed ? t('notifications.noResults') : t('notifications.empty')}
          search={{ value: searchText, onChange: setSearchText, placeholder: t('notifications.search') }}
          filter={
            filters.fields.length > 0 || (filterFields?.length ?? 0) > 0
              ? // Dans le panneau qui monte du bas, comme partout (décision 2026-11-25-filtres-en-panneau).
                { label: t('list.filters'), count: filterCount, onPress: () => setFiltersOpen(true) }
              : null
          }
          // Sous les filtres, le nombre de notifications en gras, comme « 3 logements » (décision 2026-11-22-notifications-nombre).
          header={
            query.data?.count ? (
              <ThemedText type="smallBold" testID="notifications-count">
                {query.data.count}
              </ThemedText>
            ) : null
          }
          contentContainerStyle={styles.items}
        />
        <FilterSheet list={filtersName} visible={filtersOpen} onClose={() => setFiltersOpen(false)} />
      </View>
  );

  if (back) {
    // Par-dessus les onglets : l'en-tête et son bouton retour, vers la carte d'où l'on vient.
    return (
      <ThemedView style={styles.container}>
        <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
          <BackStackProvider>
            {/* Le titre servi (« Réservations », « Messages » depuis la page d'une offre), à gauche ; sinon « Demandes », ouverte
                depuis une carte de « Mes logements » (décisions 2026-11-21-demandes-depuis-logements et
                2026-12-05-titre-liste-notifications-servi). */}
            <BackHeader title={query.data?.title ?? t('notifications.requests')} titleAlign="left" />
            <View style={styles.top} />
            {list}
          </BackStackProvider>
        </SafeAreaView>
      </ThemedView>
    );
  }

  return (
    // Le titre est dans la barre du haut de l'onglet (décision 2026-12-01-barre-du-haut-par-onglet) : pas une seconde
    // fois dans la page.
    <ThemedView style={styles.container}>
      <View style={styles.top} />
      {list}
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: Spacing.two, padding: Spacing.four },
  content: { width: '100%', maxWidth: MaxContentWidth / 2, alignSelf: 'center', paddingHorizontal: Spacing.four },
  // Juste sous la barre du haut : un petit espace avant la recherche (demande du 2026-12-01).
  top: { paddingTop: Spacing.two },
  list: { flex: 1 },
  items: { gap: Spacing.two, paddingBottom: Spacing.four },
  item: { flexDirection: 'row', gap: Spacing.three, padding: Spacing.three, borderWidth: 1, borderRadius: 8 },
  texts: { flex: 1, gap: Spacing.two },
  link: { alignSelf: 'flex-start' },
  date: { textAlign: 'right' },
  message: { fontStyle: 'italic' },
  sender: { alignSelf: 'flex-start' },
  pressed: { opacity: 0.7 },
});
