import { useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState, type ComponentRef } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { FormSheet } from '@/features/form/components/FormSheet';
import { PartnerDetails } from '@/features/partner/components/PartnerDetails';
import { PartnerMembers } from '@/features/partner/components/PartnerMembers';
import { ERROR_COLOR } from '@/features/form/components/FieldShell';
import { NetworkError } from '@/shared/api/errors';
import { BackHeader } from '@/shared/components/BackHeader';
import { BottomSheet } from '@/shared/components/BottomSheet';
import { DropdownMenu } from '@/shared/components/DropdownMenu';
import { FixedButtonBar } from '@/shared/components/FixedButtonBar';
import { Quote } from '@/shared/components/Quote';
import { showToast } from '@/shared/components/Toast';
import { StatusTag } from '@/shared/components/StatusTag';
import { useI18n } from '@/shared/i18n/I18nContext';
import { BackStackProvider } from '@/shared/navigation/BackStack';
import { formSheetLink, openServed, resolveServed, type ResolvedTarget } from '@/shared/navigation/served';
import { ThemedText } from '@/shared/theme/components/themed-text';
import { ThemedView } from '@/shared/theme/components/themed-view';
import { MaxContentWidth, Spacing } from '@/shared/theme/theme';
import { MemberSheet } from '@/features/offer/components/MemberSheet';

import { DetailBoxes } from '../components/DetailBoxes';
import { NotificationConversation } from '../components/NotificationConversation';
import { APP_LINK, NotificationText } from '../components/NotificationText';
import { SummaryLineRow } from '../components/SummaryLines';
import { useNotification, useOlderHistory } from '../hooks/useNotifications';

/**
 * La page d'une conversation (`/conversations/[uuid]`, chantier 2026-12-08-conversations ; plus de page de
 * notification, décision 2026-12-09-contrat-sans-notifications), de la forme de l'ancienne page d'une notification
 * (décision 2026-11-20-suivi-conversation) :
 * - dans la barre du haut, le type de la notification (« Demande de logement ») ;
 * - dans le menu « ⋮ », « Info » : la pastille, l'en-tête (ou le texte) et les lignes (décision 2026-11-27-detail-sans-zone-fixe) ;
 * - la page, ce qui défile : le suivi de la demande comme une conversation, le membre
 *   de l'autre partie à gauche, celles du lecteur à droite (« Toi ») ; sans demande, le message joint et la date ;
 * - dans la barre fixe du bas, un bouton vers l'écran qu'elle désigne (« Traiter la demande »).
 *
 * Ouverte, le serveur la marque lue.
 */
export function NotificationDetailScreen({ id }: { id: string }) {
  const { t } = useI18n();
  const query = useNotification(id);
  const { refetch } = query;
  // Au retour sur la page (un lien suivi, décision 2026-11-21-detail-reservation-modifier),
  // la demande est relue : ses dates, son total. Pas à la première ouverture, déjà chargée.
  const shown = useRef(false);
  useFocusEffect(
    useCallback(() => {
      if (shown.current) {
        void refetch();
      }
      shown.current = true;
    }, [refetch]),
  );
  const notification = query.data;
  // Une conversation longue : ses pages précédentes, au-dessus de la dernière (décision
  // 2026-12-09-conversation-par-pages-et-mes-offres) ; une ligne déjà dans la dernière page n'est pas répétée.
  const older = useOlderHistory(id, notification?.history_more);
  const latest = notification?.history ?? [];
  const latestIds = new Set(latest.map((step) => step.id));
  const history = [...older.older.filter((step) => !latestIds.has(step.id)), ...latest];

  // Le fil s'ouvre sur son dernier message (décision 2026-11-27-fil-dernier-message) : en bas, à l'ouverture et à chaque
  // nouveau message ; tant que le lecteur n'a pas remonté le fil lui-même, la page suit le contenu qui grandit.
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const follow = useRef(true);
  // Remonter près du haut charge les messages précédents (décision 2026-12-09-conversation-par-pages-et-mes-offres) ; ils
  // s'ajoutent au-dessus sans déplacer le message lu (`maintainVisibleContentPosition`, chaque message étant un enfant
  // direct du défilement) ; une roue en haut de l'écran pendant le chargement, hors du défilement.
  // Pas de chargement avant que le lecteur ait remonté lui-même : à l'ouverture, la page part du haut avant d'aller en bas.
  const dragged = useRef(false);
  const steps = useRef(-1);
  const stepCount = (notification?.history ?? []).length;
  if (stepCount !== steps.current) {
    follow.current = true;
  }

  // La page d'un membre (un nom dans le fil, le client ou l'hôte d'« Info ») : dans un panneau, sans ses biens (décision
  // web 2026-12-12-profil-en-panneau-fil).
  const [memberSheet, setMemberSheet] = useState<{ id: string } | null>(null);

  // Le formulaire ouvert par un bouton du bas (« Modifier », « Annuler »), dans un panneau plutôt qu'un écran
  // (décision 2026-11-26-formulaires-en-panneau).
  const [form, setForm] = useState<string | null>(null);

  // Un formulaire servi (un membre d'un partenaire touché dans son fil, décision web
  // 2026-12-14-fil-partenaire-panneau-membre) : dans le panneau des formulaires.
  function go(link: string, opensIn?: string | null) {
    // Là où le serveur le dit (contrat web 2026-12-19-ouverture-servie-partout) ; sans indication, comme avant : un
    // formulaire ou un profil dans un panneau de ce fil, un écran de l'app en page.
    const resolved = resolveServed({ link });
    const fallback = resolved?.kind === 'form' || resolved?.kind === 'member' ? 'sheet' : undefined;
    openServed({ link, opens_in: opensIn ?? null }, { fallback, sheet: openHere, onDone: () => void refetch() });
  }

  /** Un formulaire ou un profil dans un panneau de ce fil ; le reste dans l'hôte de la racine. */
  function openHere(target: Exclude<ResolvedTarget, { kind: 'screen' }>): boolean {
    if (target.kind === 'form') {
      setForm(formSheetLink(target));

      return true;
    }
    if (target.kind === 'member') {
      setMemberSheet({ id: target.id });

      return true;
    }

    return false;
  }


  // Le menu « ⋮ » de la barre du haut et son panneau « Info » : le titre, le sous-titre et les lignes (décision
  // 2026-11-27-notification-menu-info).
  // La hauteur de l'encadré flottant du haut, laissée au début de la conversation (décision 2026-12-04-encadre-flottant).
  const [topHeight, setTopHeight] = useState(0);
  const [menuOpen, setMenuOpen] = useState(false);
  const [info, setInfo] = useState(false);
  // Dans « Info », les lignes d'une demande ; les autres lignes servies (les dernières modifications d'un partenaire) ont
  // leur propre entrée, `lines` (décision 2026-11-27-menu-dernieres-modifications).
  // Les lignes d'une demande ; sinon celles servies pour « Info » (l'offre d'un message, décision 2026-12-04-info-lignes-message).
  const infoLines = notification?.booking?.lines ?? notification?.info_lines ?? [];
  const [linesOpen, setLinesOpen] = useState(false);
  const lines = notification?.lines ?? [];
  // Les entrées servies (décision 2026-11-27-menu-notification-serveur) : un lien ouvre son écran ou son formulaire ; sans
  // lien, `info` et `lines` ouvrent leur panneau, titré du libellé de l'entrée (décision 2026-11-27-info-titre-du-menu).
  // Une entrée que l'app ne sait pas ouvrir n'est pas montrée.
  const infoEntry = notification?.menu?.find((entry) => entry.key === 'info' && !entry.link) ?? null;
  // Montrée même sans lignes : son panneau dit alors `empty` (décision 2026-11-27-menu-entrees-vides).
  const linesEntry = notification?.menu?.find((entry) => entry.key === 'lines' && !entry.link) ?? null;
  // `partner` : la fiche du partenaire, la même que sa page (décision 2026-11-27-info-partenaire-en-panneau).
  const [partnerOpen, setPartnerOpen] = useState(false);
  const partnerEntry = notification?.menu?.find((entry) => entry.key === 'partner' && !entry.link && entry.record) ?? null;
  // `members` : les comptes du partenaire (décision 2026-11-27-partenaire-membres).
  const [membersOpen, setMembersOpen] = useState(false);
  const membersEntry = notification?.menu?.find((entry) => entry.key === 'members' && !entry.link && entry.record) ?? null;
  const menuEntries = (notification?.menu ?? []).flatMap((entry) => {
    if (entry.link && APP_LINK.test(entry.link)) {
      const link = entry.link;
      return [{ key: entry.key, label: entry.label, onPress: () => act(link, entry.opens_in) }];
    }
    if (entry === infoEntry) {
      return [{ key: entry.key, label: entry.label, onPress: () => setInfo(true) }];
    }
    if (entry === linesEntry) {
      return [{ key: entry.key, label: entry.label, onPress: () => setLinesOpen(true) }];
    }
    if (entry === partnerEntry) {
      return [{ key: entry.key, label: entry.label, onPress: () => setPartnerOpen(true) }];
    }
    if (entry === membersEntry) {
      return [{ key: entry.key, label: entry.label, onPress: () => setMembersOpen(true) }];
    }
    return [];
  });

  // Un lien suivi depuis un panneau du menu le ferme d'abord : il couvrirait l'écran ouvert.
  function openFromInfo(link: string, opensIn?: string | null) {
    setInfo(false);
    setLinesOpen(false);
    go(link, opensIn);
  }

  const act = go;

  // L'heure seule le jour même (décision 2026-11-20-suivi-conversation).
  // La date complète, formatée par le serveur (décision 2026-11-25-dates-formatees-serveur).
  const date = notification?.stamp ?? null;
  // Une réponse d'une autre forme : pas de pastille plutôt qu'une erreur.
  const headingTag = notification?.heading?.tag && typeof notification.heading.tag.label === 'string' ? notification.heading.tag : null;
  const hasTop = Boolean(headingTag || (notification?.boxes ?? []).some((box) => box.position === 'top'));

  return (
    <ThemedView style={styles.container}>
      <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
        <BackStackProvider>
          {/* Le titre servi dans la barre du haut (« Ma réservation », « Demande reçue ») ; « Notification » en attendant. */}
          <BackHeader
            // Le titre de l'en-tête (« Déménagement Express Douala »), à défaut celui de la notification (décision
            // 2026-11-27-page-titre-entete).
            title={notification?.heading?.title || notification?.title || t('notifications.detail')}
            // Dessous, en petit, le type du fil (« Réservation », « Abonnement ») : deux fils de la même offre se distinguent
            // (décision 2026-12-04-type-sous-le-titre).
            subtitle={notification?.type_label}
            // À gauche, après la flèche, comme les pages du profil (demande du 2026-12-01).
            titleAlign="left"
            right={
              menuEntries.length > 0 ? (
                <DropdownMenu
                  entries={menuEntries}
                  open={menuOpen}
                  onOpenChange={setMenuOpen}
                  accessibilityLabel={t('notifications.actions')}
                  testID="notification-detail-menu"
                />
              ) : null
            }
          />
          {/* Menu ouvert : un toucher ailleurs le ferme, géré par le menu lui-même (décision 2026-12-03-menu-se-ferme-partout). */}
          {query.isPending ? (
            <View style={styles.center}>
              <ActivityIndicator testID="notification-detail-loading" />
            </View>
          ) : query.isError || !notification ? (
            <View style={styles.center}>
              <ThemedText style={styles.error} accessibilityRole="alert" testID="notification-detail-error">
                {query.error instanceof NetworkError ? t('offline.message') : t('error.unknown')}
              </ThemedText>
              <Pressable accessibilityRole="button" testID="notification-detail-retry" onPress={() => query.refetch()}>
                <ThemedText type="linkPrimary">{t('form.retry')}</ThemedText>
              </Pressable>
            </View>
          ) : (
            // Plus de zone fixe en haut (décision 2026-11-27-detail-sans-zone-fixe) : l'en-tête, la pastille, le texte et
            // les lignes sont dans « Info » ; la page n'est que le fil.
            <>
              {/* En tête, fixés au-dessus des messages, les encadrés servis : le récapitulatif d'une demande (décision
                  2026-12-02-recapitulatif-demande), la gestion d'un partenaire ; la page s'ouvre sur le dernier message, ils
                  restent visibles (décision 2026-12-03-encadre-fixe-en-haut). */}
              {/* Le statut servi (un partenaire, pour ses comptes), fixé en tête du contenu au-dessus des messages (décision
                  2026-12-03-statut-fixe-en-tete). */}
              <View style={styles.page}>
                {/* Sans marge ajoutée par iOS en haut du contenu. */}
                <ScrollView
                  ref={scroll}
                  contentInsetAdjustmentBehavior="never"
                  maintainVisibleContentPosition={{ minIndexForVisible: 0 }}
                  scrollEventThrottle={16}
                  onScroll={(event) => {
                    // Près du haut, après que le lecteur a remonté lui-même : la page précédente, sans bouton.
                    if (dragged.current && event.nativeEvent.contentOffset.y < OLDER_THRESHOLD && older.more) {
                      void older.load();
                    }
                  }}
                  contentContainerStyle={[styles.body, { maxWidth: MaxContentWidth / 2 }, hasTop && { paddingTop: topHeight + Spacing.four }]}
                  onScrollBeginDrag={() => {
                    follow.current = false;
                    dragged.current = true;
                  }}
                  onContentSizeChange={() => {
                    if (!follow.current) {
                      return;
                    }
                    // Sans animation à l'ouverture ; un nouveau message glisse en vue.
                    scroll.current?.scrollToEnd({ animated: steps.current >= 0 && steps.current !== stepCount });
                    steps.current = stepCount;
                  }}
                  testID="notification-detail-scroll">
                  {history.length > 0 ? (
                    <NotificationConversation steps={history} onOpen={go} />
                  ) : (
                    <>
                      {notification.message && <Quote text={notification.message} testID="notification-detail-message" />}
                      {/* La date, après le message, alignée à droite. */}
                      {date && (
                        <ThemedText type="small" themeColor="textSecondary" style={styles.date} testID="notification-detail-date">
                          {date}
                        </ThemedText>
                      )}
                    </>
                  )}
                  {/* Sous la conversation, les encadrés servis (son avis, décision 2026-12-02-avis-encadre-demande). */}
                  <DetailBoxes boxes={notification.boxes ?? []} />
                </ScrollView>
                {older.loading && <ActivityIndicator style={styles.olderLoading} testID="notification-detail-older" />}
                {/* Par-dessus la conversation, pas dans une bande à lui : les bulles passent dessous et restent visibles de
                    chaque côté (décision 2026-12-04-encadre-flottant) ; le début de la conversation laisse sa hauteur. */}
                {hasTop && (
                  <View
                    pointerEvents="box-none"
                    onLayout={(event) => setTopHeight(event.nativeEvent.layout.height)}
                    // Le premier encadré collé à la barre du haut : aucun espace au-dessus (décision 2026-12-04-encadre-colle-a-la-barre).
                    style={[styles.fixedTop, styles.floating, { maxWidth: MaxContentWidth / 2 }, !headingTag && notification.boxes?.find((box) => box.position === 'top')?.attached && styles.fixedTopAttached]}
                    testID="notification-detail-fixed-top">
                    {headingTag && (
                      <View style={styles.headingTag} testID="notification-detail-heading-tag-row">
                        <StatusTag tag={headingTag} testID="notification-detail-heading-tag" />
                      </View>
                    )}
                    <DetailBoxes boxes={notification.boxes ?? []} position="top" />
                  </View>
                )}
              </View>
            </>
          )}
          {/* Le bouton dans la barre fixe du bas, servi : « Traiter la demande » (le propriétaire), « Modifier » tant qu'elle est en attente ou « Annuler » (le membre). */}
          {notification?.link && APP_LINK.test(notification.link) && (
            <FixedButtonBar
              label={notification.link_label ?? t('notifications.open')}
              onPress={() => notification.link && act(notification.link, notification.link_opens_in)}
              // « Annuler », à gauche, tant que le membre peut annuler sa demande (décision 2026-11-21-annuler-depuis-le-detail).
              secondary={
                notification.secondary_link && notification.secondary_link_label && APP_LINK.test(notification.secondary_link)
                  ? { label: notification.secondary_link_label, onPress: () => notification.secondary_link && act(notification.secondary_link, notification.secondary_link_opens_in) }
                  : null
              }
              testID="notification-detail-open"
            />
          )}
          {/* « Info » : titré du libellé de son entrée du menu (décision 2026-11-27-info-titre-du-menu) ; dessous, la pastille,
              le titre et le sous-titre de l'en-tête (ou le texte), puis ses lignes s'il y en a. */}
          {notification && infoEntry && (
            <BottomSheet visible={info} title={infoEntry.label} onClose={() => setInfo(false)} testID="notification-detail-info">
              <ScrollView style={styles.infoScroll} contentContainerStyle={styles.infoBody}>
                {notification.tag && (
                  <View style={styles.tagRow} testID="notification-detail-tag-row">
                    <StatusTag tag={notification.tag} testID="notification-detail-tag" />
                  </View>
                )}
                {/* Le titre en gras, en lien vers sa page s'il en a une (le nom du logement vers sa fiche) ; la pastille, le titre
                    et le sous-titre centrés (décision 2026-11-27-info-entete-centre). */}
                {/* Le titre à la taille de celui des pages, le sous-titre juste dessous (décision web 2026-12-09-info-titre-compact). */}
                {notification.heading && (
                  <View style={styles.infoHeading} testID="notification-detail-info-title-block">
                    <ThemedText
                      type="smallBold"
                      accessibilityRole={notification.heading.link ? 'link' : undefined}
                      onPress={notification.heading.link ? () => notification.heading?.link && openFromInfo(notification.heading.link, notification.heading.opens_in) : undefined}
                      style={[styles.infoCentered, styles.linkOnly, notification.heading.title_style === 'title' && styles.infoTitleLarge]}
                      testID="notification-detail-info-title">
                      {notification.heading.title}
                    </ThemedText>
                    {notification.heading.subtitle && (
                      <ThemedText type="small" themeColor="textSecondary" style={styles.infoCentered} testID="notification-detail-info-subtitle">
                        {notification.heading.subtitle}
                      </ThemedText>
                    )}
                  </View>
                )}
                {/* Le titre des lignes d’une demande, servi par le module du fil (« Détail demande de séjour »). */}
                {infoLines.length > 0 && notification.lines_title && (
                  <ThemedText type="smallBold" testID="notification-detail-info-lines-title">
                    {notification.lines_title}
                  </ThemedText>
                )}
                {infoLines.map((line) => (
                  <SummaryLineRow
                    key={line.key}
                    line={line}
                    onOpen={openFromInfo}
                    testID="notification-detail-info"
                  />
                ))}
                {/* Après les lignes (décision 2026-12-04-info-reference-abonnement). Sans en-tête, le texte de la notification, sans le nom de qui agit (décision 2026-11-20-titre-demande) ;
                    avec, quand le serveur le demande (un abonnement, décision 2026-12-04-info-texte-abonnement). */}
                {(!notification.heading || notification.info_text) && (
                  <NotificationText
                    type="default"
                    body={notification.summary ?? notification.body}
                    links={notification.text_links ?? []}
                    onLink={openFromInfo}
                    testID="notification-detail-text"
                  />
                )}
              </ScrollView>
            </BottomSheet>
          )}
          {/* Les lignes servies (« Dernières modifications » d'un partenaire), à taille maximale, titrées du libellé de leur
              entrée (décision 2026-11-27-menu-dernieres-modifications). */}
          {linesEntry && (
            <BottomSheet visible={linesOpen} title={linesEntry.label} onClose={() => setLinesOpen(false)} testID="notification-detail-lines">
              <ScrollView style={styles.infoScroll} contentContainerStyle={styles.infoBody}>
                {lines.map((line) => (
                  <SummaryLineRow key={line.key} line={line} onOpen={openFromInfo} testID="notification-detail-lines" />
                ))}
                {lines.length === 0 && linesEntry.empty && (
                  <ThemedText themeColor="textSecondary" style={styles.empty} testID="notification-detail-lines-empty">
                    {linesEntry.empty}
                  </ThemedText>
                )}
              </ScrollView>
            </BottomSheet>
          )}
          {/* La fiche du partenaire, à taille maximale, titrée du libellé de son entrée (« Info »). */}
          {partnerEntry?.record && (
            <BottomSheet visible={partnerOpen} title={partnerEntry.label} onClose={() => setPartnerOpen(false)} testID="notification-detail-partner">
              <PartnerDetails id={partnerEntry.record} />
            </BottomSheet>
          )}
          {/* Les membres du partenaire, à taille maximale, titrés du libellé de leur entrée (« Membres »). */}
          {membersEntry?.record && (
            <BottomSheet visible={membersOpen} title={membersEntry.label} onClose={() => setMembersOpen(false)} testID="notification-detail-members">
              <PartnerMembers id={membersEntry.record} />
            </BottomSheet>
          )}
          {/* Envoyé : le panneau se ferme, le message s'affiche, la demande est relue (ses dates, son statut). */}
          <MemberSheet member={memberSheet} onClose={() => setMemberSheet(null)} />
          <FormSheet
            link={form}
            // À la hauteur que sert le formulaire (« Répondre » : un message), jusqu'à la taille maximale (décisions
            // 2026-11-27-repondre-en-panneau et 2026-12-01-panneau-hauteur-servie).
            onClose={() => setForm(null)}
            onDone={(message) => {
              setForm(null);
              showToast(message);
              void refetch();
            }}
            testID="notification-detail-form"
          />
        </BackStackProvider>
      </SafeAreaView>
    </ThemedView>
  );
}

/** À combien de points du haut les messages précédents se chargent. */
const OLDER_THRESHOLD = 300;

const styles = StyleSheet.create({
  container: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: Spacing.two, padding: Spacing.four },
  error: { color: ERROR_COLOR },
  // Le lien sur le texte seul (décision 2026-11-22-liens-sur-le-texte).
  linkOnly: { alignSelf: 'center' },
  infoCentered: { textAlign: 'center' },
  // Le titre et son sous-titre, rapprochés.
  infoHeading: { gap: Spacing.half },
  // La pastille du statut, en tête du panneau « Info », centrée.
  tagRow: { flexDirection: 'row', justifyContent: 'center' },
  body: { width: '100%', alignSelf: 'center', padding: Spacing.four, gap: Spacing.three },
  // Les encadrés fixés en haut : la largeur et les marges du fil, sans marge dessous (le fil a la sienne).
  fixedTop: { width: '100%', alignSelf: 'center', paddingHorizontal: Spacing.four, paddingTop: Spacing.four },
  // Collé à la barre, un peu d’air au-dessus du statut (décision web 2026-12-09-statut-sans-fond).
  fixedTopAttached: { paddingTop: Spacing.two },
  // La zone de la conversation, et l'encadré du haut qui flotte par-dessus (décision 2026-12-04-encadre-flottant).
  page: { flex: 1 },
  floating: { position: 'absolute', top: 0, left: 0, right: 0, zIndex: 2 },
  // La roue des messages précédents, en haut de la conversation, par-dessus.
  olderLoading: { position: 'absolute', top: Spacing.three, alignSelf: 'center', zIndex: 3 },
  // La pastille à sa largeur, centrée (décision 2026-12-03-statut-fixe-en-tete).
  headingTag: { flexDirection: 'row', justifyContent: 'center' },
  // Le style « titre » servi (`title_style`), comme le titre d'une liste (« appliquer le style titre sur le titre du contenu »).
  infoTitleLarge: { fontSize: 18, lineHeight: 24, fontWeight: '700' },
  date: { textAlign: 'right' },
  // Les panneaux du menu (« Info », les lignes) : à leur taille maximale (décision 2026-11-27-info-taille-maximale), ils
  // défilent s'ils dépassent.
  infoScroll: { flex: 1 },
  // Un panneau sans rien à montrer : son texte, centré.
  empty: { textAlign: 'center' },
  infoBody: { gap: Spacing.three, padding: Spacing.four },
});
