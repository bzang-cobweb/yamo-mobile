import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState, type PropsWithChildren, type ReactNode } from 'react';
import { ActivityIndicator, Alert, Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { ERROR_COLOR } from '@/features/form/components/FieldShell';
import { BackHeader } from '@/shared/components/BackHeader';
import { BarAction } from '@/shared/components/BarAction';
import { BottomSheet } from '@/shared/components/BottomSheet';
import { DropdownMenu } from '@/shared/components/DropdownMenu';
import { FixedButtonBar } from '@/shared/components/FixedButtonBar';
import { showToast, ToastHost } from '@/shared/components/Toast';
import { useListDefinition } from '@/features/list/hooks/useListDefinition';
import { ITEM_LINK, LIST_LINK } from '@/features/list/services/ListService';
import { ActionHost, toItemAction } from '@/shared/components/ActionIcon';
import type { ListFooter, ListHeading, ListItem, ListItemAction } from '@/features/list/types';
import { activeFilterCount, chooseFilter, isFixedFilter, setFilterFields, useListFilters } from '@/features/list/utils/filters';
import { FilterButtons } from '@/features/list/components/FilterButtons';
import { openListFooter } from '@/features/list/utils/openListFooter';
import { NetworkError } from '@/shared/api/errors';
import { ListItemCard } from '@/features/list/components/ListItemCard';
import { useItemActions } from '@/features/list/hooks/useItemActions';
import { ActionPanel, fitsPanel, knowsPanel } from '@/features/list/components/ActionPanel';
import { FilterSheet } from '@/features/list/components/FilterSheet';
import { StatusTag, TONE_COLORS } from '@/shared/components/StatusTag';
import { ListSheet } from '@/features/list/components/ListSheet';
import { FormSheet } from '@/features/form/components/FormSheet';
import { useFormLayer } from '@/features/form/hooks/useFormLayer';
import { formSheetLink, openServed, type ResolvedTarget } from '@/shared/navigation/served';
import { List } from '@/shared/components/List';
import { SEARCH_DELAY, useDebounced } from '@/shared/hooks/useDebounced';
import { BackStackProvider } from '@/shared/navigation/BackStack';
import { ThemedText } from '@/shared/theme/components/themed-text';
import { ThemedView } from '@/shared/theme/components/themed-view';
import { Spacing } from '@/shared/theme/theme';

import { useAuth } from '../hooks/useAuth';
import { profileFormService, profileSubmission } from '../services/ProfileFormService';
import { verifyByCode } from '../utils/code-page';
import { profileContentStyle } from '@/features/auth/utils/profile-content-style';

import { ProfileScreenShell } from './ProfileFormScreen';

/** L'écran d'une liste servie : `/lists/partner.invitations`. */

/**
 * Écran de toute liste du profil (`/lists/[list]`), sans la connaître
 * d'avance (décision 2026-11-18-adresses-liste-generique) : l'API en donne le
 * titre, affiché dans l'en-tête, le texte d'une liste vide, le bouton de
 * création et les items.
 *
 * - Le lien de création, fixe sous la recherche et aligné à droite (décision
 *   2026-11-18-lien-creation-sous-recherche), ouvre son formulaire (`/forms/[form]`).
 * - Toucher un item ouvre son formulaire lié à l'enregistrement (`?record=`).
 * - Le bouton de retrait d'un item demande confirmation, envoie le retrait décrit
 *   par l'API, puis affiche son message. Un retrait que l'app ne sait pas
 *   exécuter (méthode, point d'API ou suite inconnus) n'est pas proposé.
 *
 * Les items arrivent par pages (décision 2026-11-18-contrat-liste-infinie-role-admin) :
 * la suite se charge en approchant du bas, avec le composant générique `List`.
 * La liste repart de la première page à chaque retour sur l'écran, après un
 * retrait, et quand on la tire vers le bas ; au retour d'un formulaire
 * enregistré, elle en affiche la confirmation.
 *
 * Une liste cherchable (`search` servi par l'API) affiche un champ de recherche ;
 * la recherche part 300 ms après la dernière frappe, côté serveur (décision
 * 2026-11-18-recherche-dans-la-liste).
 *
 * Décrits par l'API aussi (décision 2026-11-19-contrat-reservations-logements-profil) :
 * les filtres (lien « Filtres », comme l'accueil), un bouton fixe en bas (un
 * formulaire, ou un écran de l'app), des boutons sur une carte (« Accepter »,
 * « Refuser »), et un compteur de carte qui ouvre une autre liste déjà filtrée.
 */
/**
 * `headingType` : le style du titre en tête des items ; `subtitle`, celui du titre de la fiche d'une offre (la note de
 * la liste des avis, décision 2026-11-25-liste-avis-note-style-titre-fiche).
 */
export function ProfileListScreen({
  list,
  headingType = 'smallBold',
  bare = false,
  onOpenForm,
  fit = false,
}: {
  list: string;
  headingType?: 'smallBold' | 'subtitle';
  /**
   * Ouvrir sur place le formulaire du bouton de création ou du pied de page (« Créer une liste » dans le panneau, décision
   * 2026-12-01-panneau-favoris-servi) ; absent : son écran (`/forms/[form]`).
   */
  onOpenForm?: (target: { form: string; record?: string }) => void;
  /** Dans un panneau adapté au contenu : la liste prend la hauteur de ses cartes (décision 2026-12-01-panneau-hauteur-servie). */
  fit?: boolean;
  /** Sans cadre de page (barre du haut, retour) : la liste dans un panneau (les avis d'une offre, décision
   *  2026-11-27-reservations-oeil-voir). */
  bare?: boolean;
}) {
  const Shell = bare ? (fit ? FitShell : BareShell) : ProfileScreenShell;
  const { t } = useAuth();
  const [searchText, setSearchText] = useState('');
  const search = useDebounced(searchText.trim(), SEARCH_DELAY);
  const filters = useListFilters(list);
  const query = useListDefinition(list, search, filters.values);
  const insets = useSafeAreaInsets();
  const filterFields = query.data?.filters;

  useEffect(() => {
    if (filterFields) {
      setFilterFields(list, filterFields);
    }
  }, [list, filterFields]);
  const { reload, refetch } = query;
  const [refreshing, setRefreshing] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  // La carte dont le menu « Actions » est ouvert (décision 2026-11-21-actions-en-menu).
  const [openMenu, setOpenMenu] = useState<string | null>(null);

  // Au premier affichage, la requête part déjà : ne recharger qu'aux retours.
  const shown = useRef(false);

  useFocusEffect(
    useCallback(() => {
      if (shown.current) {
        void reload();
      }
      shown.current = true;
    }, [reload]),
  );

  async function refresh() {
    setRefreshing(true);

    try {
      await reload();
    } finally {
      setRefreshing(false);
    }
  }



  // Un bouton de carte : un formulaire, un écran, ou un envoi après confirmation.
  // Le panneau d'une action, ouvert par-dessus la liste (décision 2026-11-27-action-panneau).
  const [panel, setPanel] = useState<ListItemAction | null>(null);
  // Un panneau que cette version de l'app ne connaît pas : rien.
  // Un formulaire servi en panneau par une carte (une invitation reçue, décision web 2026-12-14-invitations-recues-liste) :
  // le panneau des formulaires du haut, qui recharge la liste une fois envoyé.
  const { press: pressAction } = useItemActions({ onDone: reload, onPanel: (action) => action.panel && knowsPanel(action.panel.name) && setPanel(action), onSheet: (link) => openFormLink(link) });

  // Un menu ⋮ ouvert se ferme au premier toucher ailleurs, qui ne fait rien d'autre (décision
  // 2026-11-21-menu-fermer-ailleurs) : vrai s'il y en avait un.
  function closeMenu(): boolean {
    if (openMenu === null) {
      return false;
    }
    setOpenMenu(null);

    return true;
  }

  // Le menu ⋮ de la barre du haut (« Renommer », « Supprimer » une liste de favoris, décision 2026-11-27-listes-de-favoris).
  const [headerMenuOpen, setHeaderMenuOpen] = useState(false);
  // Le formulaire ouvert depuis ce menu, en panneau : son lien (`/forms/offer.wishlist?record=3`), ou `null`.
  const [headerForm, setHeaderForm] = useState<string | null>(null);
  // La liste est elle-même dans un panneau (les avis d'une annonce) : il se pose par-dessus, dans la même fenêtre (contrat
  // web 2027-01-01-signaler-un-avis) ; deux fenêtres iOS empilées bloquaient l'écran.
  const formLayer = useFormLayer(() => void reload(), 'profile-list-header-form');
  const openFormLink = (link: string) => (formLayer ?? setHeaderForm)(link);
  // Une liste servie ouverte par le menu du haut, dans un panneau (« Tarifs », décision 2026-12-04-tarifs-en-panneau).
  const [headerList, setHeaderList] = useState<{ list: string; filter: Record<string, string> } | null>(null);

  /** Un formulaire ou une liste en panneau, par-dessus cet écran (son formulaire du haut, sa liste du haut). */
  function openHere(target: Exclude<ResolvedTarget, { kind: 'screen' }>): boolean {
    if (target.kind === 'form') {
      setHeaderForm(formSheetLink(target));

      return true;
    }
    if (target.kind === 'list') {
      setHeaderList({ list: target.list, filter: target.filter });

      return true;
    }

    return false;
  }

  /** Une action du menu du haut : son formulaire, ou son envoi après confirmation ; « back » referme l'écran. */
  function pressHeaderAction(action: ListItemAction) {
    // Là où le serveur le dit, un panneau dans celui de cet écran (décision web 2026-12-19-sans-indication-une-page).
    if (action.link) {
      openServed({ link: action.link, opens_in: action.opens_in ?? null }, { sheet: openHere, onDone: () => void reload() });

      return;
    }
    if (action.list) {
      openServed({ list: action.list, filter: action.filter ?? {}, opens_in: action.opens_in ?? null }, { sheet: openHere, onDone: () => void reload() });

      return;
    }
    if (action.form) {
      openServed({ form: action.form.form, record: action.form.record, opens_in: action.opens_in ?? null }, { sheet: openHere, onDone: () => void reload() });

      return;
    }
    const submission = action.submission ? profileSubmission({ ...action.submission, label: action.label }) : null;
    if (submission === null) {
      return;
    }

    async function send() {
      if (submission === null) {
        return;
      }
      try {
        const result = await profileFormService.submit(submission, {});
        // Un code envoyé : l'opération attend le code, dans la page du code ; fermée avant, rien n'est fait, la liste se
        // recharge quand même (décision 2026-11-28-app-page-du-code).
        if (result.kind === 'challenge') {
          const verified = await verifyByCode(result.challenge);
          if (verified === null) {
            await reload();

            return;
          }
        }
      } catch {
        showToast(t('error.unknown'), 'danger');

        return;
      }
      showToast(submission.success.message);
      // La liste supprimée : retour à l'écran d'avant, qui se recharge.
      if (submission.success.action === 'back') {
        router.back();
      } else {
        await reload();
      }
    }

    if (action.confirm) {
      Alert.alert(action.confirm, undefined, [
        { text: t('list.cancel'), style: 'cancel' },
        { text: action.label, style: action.style === 'destructive' ? 'destructive' : 'default', onPress: () => void send() },
      ]);
    } else {
      void send();
    }
  }

  /**
   * Un formulaire de la liste, là où le serveur le dit (décision web 2026-12-19-sans-indication-une-page) ; en panneau,
   * dans celui de l'écran qui la montre s'il en a un, sinon par-dessus cette liste.
   */
  function openForm(target: { form: string; record?: string | null; opens_in?: string | null }) {
    openServed(
      { form: target.form, record: target.record ?? null, opens_in: target.opens_in ?? null },
      {
        sheet: (resolved) => {
          if (resolved.kind === 'form' && onOpenForm) {
            onOpenForm({ form: resolved.form, ...(resolved.record ? { record: resolved.record } : {}) });

            return true;
          }

          return openHere(resolved);
        },
        onDone: () => void reload(),
      },
    );
  }

  /** Le pied de page : son formulaire (lié à son enregistrement), sinon son écran. */
  function pressFooter(footer: ListFooter) {
    // Là où le serveur le dit : un panneau par-dessus cet écran (décision web 2026-12-15-selecteur-dans-le-panneau), une page
    // ou la modale.
    if (footer.form) {
      openForm({ form: footer.form, record: footer.record, opens_in: footer.opens_in });
    } else {
      openListFooter(footer, { sheet: openHere, onDone: () => void reload() });
    }
  }

  const definition = query.data;
  const headerActions = bare ? [] : (definition?.header_actions ?? []);
  const headerMenu =
    headerActions.length > 0 ? (
      <DropdownMenu
        entries={headerActions.map((action, index) => ({ key: `header-${index}`, label: action.label, danger: action.style === 'destructive', onPress: () => pressHeaderAction(action) }))}
        open={headerMenuOpen}
        onOpenChange={(next) => {
          setOpenMenu(null);
          setHeaderMenuOpen(next);
        }}
        accessibilityLabel={`${t('list.actions')} ${definition?.title ?? ''}`}
        testID="profile-list-header-menu"
      />
    ) : null;

  function renderItem(item: ListItem) {
    return (
      <ListItemCard
        item={item}
        menu={Boolean(definition?.menu)}
        open={openMenu === item.id}
        onMenuChange={setOpenMenu}
        onCloseMenu={closeMenu}
        onAction={pressAction}
        // Plusieurs par ligne : comme l'accueil, la place de la photo réservée et les cartes d'une ligne de même hauteur
        // (décision 2026-12-01-cartes-en-colonnes-alignees).
        grid={(definition?.columns ?? 1) > 1}
      />
    );
  }

  if (query.isPending || query.isError || !definition) {
    return (
      <Shell title={definition?.title ?? ''}>
        {query.isPending ? (
          <View style={styles.center} accessibilityLabel={t('list.loading')}>
            <ActivityIndicator />
          </View>
        ) : (
          <View style={styles.center}>
            <ThemedText style={styles.error} accessibilityRole="alert">
              {query.error instanceof NetworkError ? t('offline.message') : t('error.unknown')}
            </ThemedText>
            <Pressable accessibilityRole="button" testID="profile-list-retry" onPress={() => refetch()}>
              <ThemedText type="linkPrimary">{query.error instanceof NetworkError ? t('offline.retry') : t('form.retry')}</ThemedText>
            </Pressable>
          </View>
        )}
      </Shell>
    );
  }

  // Un lien servi sous la recherche, s'il mène à un écran connu de l'app (décision 2026-12-05-lien-sous-la-recherche).
  // Un écran connu, ou une liste servie (`/lists/…`, ses filtres avec elle : les invitations en attente d'un partenaire,
  // décision web 2026-12-13-membres-invitations-en-attente).
  const topLink = definition.top_link && (ITEM_LINK.test(definition.top_link.link) || LIST_LINK.test(definition.top_link.link)) ? definition.top_link : null;
  const topFilter = (definition.filters ?? []).find((field) => field.placement === 'top' && (field.options ?? []).length > 1) ?? null;

  /**
   * Un intitulé servi : son titre, son sous-titre, sa note, sa pastille ; centré quand le serveur le demande. En tête des
   * items (`heading`), ou au-dessus de la recherche (`intro`, les informations d'un pack, décision web
   * 2026-12-15-page-pack-infos-en-tete).
   */
  const renderHeading = (heading: ListHeading | null | undefined, testID: string, intro = false) =>
    heading ? (
      <View style={[styles.heading, heading.align === 'center' && styles.headingCentered, intro && styles.intro]} testID={testID}>
        {heading.title && (
          <ThemedText type={heading.title_style === 'title' ? 'default' : headingType} style={[styles.headingText, heading.title_style === 'title' && styles.headingTitle, heading.align === 'center' && styles.headingTextCentered]} testID={`${testID}-title`}>
            {heading.title}
          </ThemedText>
        )}
        {heading.subtitle && (
          <ThemedText type="small" themeColor="textSecondary" style={[styles.headingText, heading.align === 'center' && styles.headingTextCentered]} testID={`${testID}-subtitle`}>
            {heading.subtitle}
          </ThemedText>
        )}
        {/* Sa note, dans la couleur de celle d'un formulaire (décision 2026-12-04-note-en-tete-liste). */}
        {heading.note && (
          <ThemedText type="small" style={[{ color: TONE_COLORS.warning }, styles.headingText, heading.align === 'center' && styles.headingTextCentered]} testID={`${testID}-note`}>
            {heading.note}
          </ThemedText>
        )}
        {/* Sa pastille, en dernier, sous ses textes (le statut d'un pack, décision web 2026-12-14-pastille-statut-pack). */}
        {heading.tag && <StatusTag tag={heading.tag} style={heading.align === 'center' && styles.headingTagCentered} testID={`${testID}-tag`} />}
      </View>
    ) : null;
  const headingNode = renderHeading(definition.heading, 'profile-list-heading');
  const introNode = renderHeading(definition.intro, 'profile-list-intro', true);

  const body = (
    // Ce que la liste sait faire pour les icônes qu'elle affiche (croix, corbeille…) : un formulaire servi dans le panneau
    // du haut, un panneau de l'app, et se recharger après un envoi (décision web 2026-12-15-composant-icone-action).
    <ActionHost onSheet={openFormLink} onPanel={(action) => action.panel && knowsPanel(action.panel.name) && setPanel(action)} onDone={reload}>
      {/* Menu ouvert : un toucher ailleurs que sur un bouton ou une carte (entre les cartes, l'intitulé, le vide) le
          referme (décision 2026-11-24-menu-se-ferme-au-toucher). */}
      <View
        style={fit ? styles.shrink : styles.fill}
        testID="profile-list-area"
        onStartShouldSetResponder={() => openMenu !== null || headerMenuOpen}
        onResponderRelease={() => {
          setOpenMenu(null);
          setHeaderMenuOpen(false);
        }}>
      <List
        testID="profile-list"
        items={definition.items}
        seen={definition.seen ?? null}
        keyExtractor={(item) => item.id}
        renderItem={renderItem}
        hasMore={query.hasNextPage}
        onLoadMore={() => query.fetchNextPage()}
        loadingMore={query.isFetchingNextPage}
        loadingMoreLabel={t('list.loading')}
        refreshing={refreshing}
        onRefresh={() => void refresh()}
        empty={activeFilterCount(definition.filters ?? [], filters.values) > 0 ? t('list.noFilterResults') : search ? t('list.noResults') : definition.empty}
        top={
          // Un filtre servi en boutons au-dessus de la recherche (décision web 2026-12-10-avis-filtre-en-haut) ; avant lui,
          // ce dont parle la liste (`intro`, un pack).
          introNode || topFilter ? (
            <>
              {introNode}
              {topFilter && (
                <FilterButtons
                  field={topFilter}
                  value={typeof filters.values[topFilter.name] === 'string' ? (filters.values[topFilter.name] as string) : null}
                  onChoose={(value) => chooseFilter(list, topFilter.name, value)}
                />
              )}
            </>
          ) : null
        }
        search={definition.search ? { value: searchText, onChange: setSearchText, placeholder: definition.search, onFocus: () => setOpenMenu(null) } : null}
        filter={
          // Pas de lien « Filtres » quand tous sont cachés (l'offre des avis, décision 2026-11-25-liste-avis-generique).
          definition.filters && definition.filters.some((field) => !isFixedFilter(field))
            ? {
                label: t('list.filters'),
                count: activeFilterCount(definition.filters, filters.values),
                // Dans le panneau qui monte du bas, comme partout (décision 2026-11-25-filtres-en-panneau).
                onPress: () => setFiltersOpen(true),
              }
            : null
        }
        // Sous les filtres, en tête des items : l'intitulé servi, son titre en gras et dessous son sous-titre (le
        // logement des « Demandes » et sa ligne du type, décisions 2026-11-21-demandes-titre-sous-filtres et
        // 2026-11-21-demandes-d-une-offre).
        // Sous les filtres, en tête des items, l'intitulé servi.
        header={headingNode}
        onScrollBeginDrag={() => {
          setOpenMenu(null);
          setHeaderMenuOpen(false);
        }}
        // Deux cartes par ligne quand l'API le demande (« Récemment consultés », décision 2026-11-27-listes-de-favoris).
        columns={definition.columns ?? 1}
        fit={fit}
        contentContainerStyle={[profileContentStyle, !definition.footer && { paddingBottom: Math.max(insets.bottom, Spacing.four) }]}
        create={
          definition.create
            ? {
                label: definition.create.label,
                icon: definition.create.icon ?? undefined,
                onPress: () => {
                  const create = definition.create;
                  if (!create) {
                    return;
                  }
                  // Là où le serveur le dit (décision web 2026-12-19-sans-indication-une-page).
                  openForm({ form: create.form, record: create.record, opens_in: create.opens_in });
                },
              }
            : topLink
              ? // Un écran de l'app, sous la recherche (décision 2026-12-05-lien-sous-la-recherche).
                {
                  label: topLink.label,
                  icon: topLink.icon,
                  count: topLink.count,
                  // Le geste commun des actions servies : un écran, une liste avec ses filtres (décision web
                  // 2026-12-15-composant-icone-action).
                  // Une liste servie `opens_in: sheet` : dans un panneau, comme celles du menu ⋮ (décision web
                  // 2026-12-17-invitations-en-panneau).
                  onPress: () =>
                    topLink.opens_in === 'sheet' && topLink.list
                      ? setHeaderList({ list: topLink.list, filter: topLink.filter ?? {} })
                      : pressAction(toItemAction({ label: topLink.label, link: topLink.link, list: topLink.list ?? null, filter: topLink.filter ?? undefined, opens_in: topLink.opens_in ?? null })),
                }
              : null
        }
      />
      </View>
      {/* Le bouton fixe en bas : un formulaire (« Ajouter un logement ») ou un écran (« Rechercher un logement »). */}
      {definition.footer && (
        <FixedButtonBar label={definition.footer.label} onPress={() => definition.footer && pressFooter(definition.footer)} testID="profile-list-footer" />
      )}
      <FilterSheet list={list} visible={filtersOpen} subtitle={definition?.filters_subtitle ?? null} onClose={() => setFiltersOpen(false)} />
      {/* Envoyé : le panneau se ferme, le message s'affiche, la liste (et son titre) se recharge. */}
      <FormSheet
        link={headerForm}
        onClose={() => setHeaderForm(null)}
        onDone={(message) => {
          setHeaderForm(null);
          showToast(message);
          void reload();
        }}
        testID="profile-list-header-form"
      />
      {/* La liste ouverte par le menu du haut (« Tarifs »), dans un panneau : son titre, ses cartes. Fermée, la liste est
          relue : ce qui y a été fait (un pack pris depuis « Tarifs ») se voit ici (« Mes packs »). */}
      {headerList && (
        <ListSheet
          visible
          list={headerList.list}
          filter={headerList.filter}
          onClose={() => {
            setHeaderList(null);
            void reload();
          }}
          onDone={(message) => {
            setHeaderList(null);
            showToast(message);
            void reload();
          }}
          testID="profile-list-header-list"
        />
      )}
      {/* Le panneau d'une action (« Statistiques »), titré de son libellé : à taille maximale, ou à la hauteur de son
          contenu (un membre, décision 2026-12-05-panneau-membre-hauteur). */}
      {/* Fermé, la liste est relue : ce qui a changé dans le panneau (un membre fait administrateur, décision
          2026-12-05-membres-panneau) s'y voit. */}
      <BottomSheet
        visible={panel !== null}
        title={panel?.label ?? ''}
        // Son sous-titre servi (le titre de l'annonce d'un avis, décision web 2026-12-18-avis-cartes-sous-titre-du-panneau).
        subtitle={panel?.subtitle ?? null}
        fitContent={panel?.panel ? fitsPanel(panel.panel.name) : false}
        onClose={() => {
          setPanel(null);
          void reload();
        }}
        overlay={<ToastHost announce={false} />}
        testID="profile-list-panel">
        {panel?.panel && (
          <ActionPanel
            name={panel.panel.name}
            record={panel.panel.record}
            onDone={() => {
              setPanel(null);
              void reload();
            }}
          />
        )}
      </BottomSheet>
    </ActionHost>
  );

  // L'icône servie de la barre (« + » de « Mes packs »), avant le menu ⋮ : son formulaire dans le panneau du haut.
  const barAction = bare ? null : (definition.bar_action ?? null);
  const right =
    barAction || headerMenu ? (
      <View style={styles.barRight}>
        {barAction && (
          <ActionHost onSheet={openFormLink} onDone={reload}>
            <BarAction action={barAction} testID={`profile-list-bar-${barAction.key}`} />
          </ActionHost>
        )}
        {headerMenu}
      </View>
    ) : null;

  // Avec un menu du haut ou une icône : le même cadre, à droite de la barre (le retour reste à gauche).
  return right ? (
    <MenuShell title={definition.title} subtitle={definition.subtitle ?? null} right={right}>
      {body}
    </MenuShell>
  ) : (
    <Shell title={definition.title} subtitle={definition.subtitle ?? null} scrolls={false}>
      {body}
    </Shell>
  );
}

export { SEARCH_DELAY };

/**
 * Le cadre d'une liste dont la barre du haut porte un menu ⋮ à droite (une liste de favoris ouverte, décision
 * 2026-11-27-listes-de-favoris) : celui de `ProfileScreenShell` (sans défilement, titre à gauche), avec `right` dans la barre.
 */
function MenuShell({ title, subtitle, right, children }: PropsWithChildren<{ title: string; subtitle?: string | null; right: ReactNode }>) {
  return (
    <ThemedView style={styles.fill}>
      <SafeAreaView style={styles.fill} edges={['top', 'left', 'right']}>
        <BackStackProvider>
          <BackHeader title={title} subtitle={subtitle} right={right} titleAlign="left" />
          <View style={styles.fill}>{children}</View>
        </BackStackProvider>
      </SafeAreaView>
    </ThemedView>
  );
}

/** La liste sans cadre de page : dans un panneau, qui a déjà son titre et sa croix. */
function BareShell({ children }: PropsWithChildren<{ title: string; scrolls?: boolean }>) {
  return <View style={styles.fill}>{children}</View>;
}

/** La liste sans cadre, dans un panneau adapté au contenu : elle ne remplit pas la place. */
function FitShell({ children }: PropsWithChildren<{ title: string; scrolls?: boolean }>) {
  return <View style={styles.shrink}>{children}</View>;
}

const styles = StyleSheet.create({
  barRight: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  center: { alignItems: 'center', gap: Spacing.two, paddingVertical: Spacing.four },
  error: { color: ERROR_COLOR },
  // À gauche, par défaut : le nombre d'éléments trouvés (demande du 2026-12-10, remplace la décision 2026-11-25-nombre-centre).
  heading: { gap: Spacing.half, alignItems: 'flex-start' },
  headingText: { textAlign: 'left' },
  headingCentered: { alignItems: 'center', alignSelf: 'stretch' },
  headingTextCentered: { textAlign: 'center' },
  headingTagCentered: { alignSelf: 'center' },
  // Ce dont parle la liste, au-dessus de la recherche : de l'air avant elle.
  intro: { marginBottom: Spacing.four },
  // Au style du titre d'une page, une offre ou un partenaire (18, gras) : le nom d'un pack (décision web 2026-12-15-page-pack-infos-en-tete).
  headingTitle: { fontSize: 18, lineHeight: 24, fontWeight: '700' },
  fill: { flex: 1 },
  shrink: { flexShrink: 1 },
});
