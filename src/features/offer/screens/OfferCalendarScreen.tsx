import { useQueryClient } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { useFocusEffect } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useCallback, useState, type ReactElement } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ERROR_COLOR } from '@/features/form/components/FieldShell';
import { FormSheet } from '@/features/form/components/FormSheet';
import { ItemActionButtons } from '@/features/list/components/ItemActionButtons';
import { ListItemCard } from '@/features/list/components/ListItemCard';
import type { ListItem } from '@/features/list/types';
import { ActionHost } from '@/shared/components/ActionIcon';
import { useItemActions } from '@/features/list/hooks/useItemActions';
import { ITEM_LINK } from '@/features/list/services/ListService';
import { NetworkError } from '@/shared/api/errors';
import { BackHeader } from '@/shared/components/BackHeader';
import { MonthGrid } from '@/shared/components/MonthGrid';
import { showToast } from '@/shared/components/Toast';
import { StatusTag, TONE_COLORS } from '@/shared/components/StatusTag';
import { useI18n } from '@/shared/i18n/I18nContext';
import { BackStackProvider } from '@/shared/navigation/BackStack';
import { openServed } from '@/shared/navigation/served';
import { ThemedText } from '@/shared/theme/components/themed-text';
import { ThemedView } from '@/shared/theme/components/themed-view';
import { useTheme } from '@/shared/theme/hooks/use-theme';
import { MaxContentWidth, Spacing } from '@/shared/theme/theme';

import { calendarKey, useOfferCalendar, useOfferCalendarDay, type CalendarSource } from '../hooks/useOfferCalendar';
import type { OfferCalendarDayOffer, OfferCalendarEntry } from '../types';

/** La couleur d'une case de la légende, comme dans la grille. */
const LEGEND_COLORS: Record<string, string> = {
  accepted: TONE_COLORS.success,
  pending: TONE_COLORS.warning,
  conflict: TONE_COLORS.danger,
  blocked: TONE_COLORS.blocked,
};

/**
 * Le calendrier d'une offre, pour son propriétaire (décision
 * 2026-11-19-contrat-calendrier-offre) : un mois en grille (flèches ou glissement),
 * la légende, et, en touchant un jour, un panneau en bas avec ses demandes (Accepter,
 * Refuser) et « Bloquer ce jour » ou « Débloquer ». Tout est décrit par l'API.
 */
export function OfferCalendarScreen({
  id,
  endpoint,
  month: monthParam = null,
  day: initialDay = null,
  embedded = false,
}: {
  id?: string;
  /** Une adresse servie au lieu d'une offre : le calendrier de toutes ses offres (décision 2026-12-02-calendrier-mes-offres). */
  endpoint?: string;
  /** Mois ouvert d'abord (`AAAA-MM`) ; `null` : le mois courant. */
  month?: string | null;
  /** Jour montré d'abord (`AAAA-MM-JJ`), son mois ouvert (décision 2026-12-02-calendrier-offres-du-jour) ; `null` : aucun. */
  day?: string | null;
  /** Dans un onglet de la barre de « Mes offres » : sans sa barre du haut, celle de la page la remplace. */
  embedded?: boolean;
}) {
  const source: CalendarSource = endpoint !== undefined ? { endpoint } : { id: String(id) };
  const key = calendarKey(source);
  const { t } = useI18n();
  const queryClient = useQueryClient();
  const initialMonth = initialDay ? initialDay.slice(0, 7) : monthParam;
  const [month, setMonth] = useState<string | null>(initialMonth);
  const [selected, setSelected] = useState<string | null>(initialDay);
  const calendar = useOfferCalendar(source, month);
  const data = calendar.data;
  // Le jour montré sous la grille (décision 2026-12-02-calendrier-jour-selectionne) : celui touché, sinon aujourd'hui
  // dans le mois courant, sinon le 1er du mois affiché.
  const shown = data ? (selected?.startsWith(data.month) ? selected : defaultDay(data.month)) : null;
  const day = useOfferCalendarDay(source, shown);

  async function refresh() {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['offer-calendar', key] }),
      queryClient.invalidateQueries({ queryKey: ['offer-calendar-day', key] }),
    ]);
  }

  // Le message d'une réponse dans le bandeau flottant (décision 2026-11-21-bandeau-messages).
  // Un bouton servi en panneau : son formulaire par-dessus le calendrier, à sa hauteur (décision
  // 2026-12-07-calendrier-boutons-en-panneau).
  const [sheetLink, setSheetLink] = useState<string | null>(null);
  const { press } = useItemActions({ onDone: refresh, onSheet: setSheetLink });

  // Au retour d'un autre écran, le mois et le jour se rechargent (une demande a pu changer ailleurs).
  useFocusEffect(
    useCallback(() => {
      void queryClient.invalidateQueries({ queryKey: ['offer-calendar', key] });
      void queryClient.invalidateQueries({ queryKey: ['offer-calendar-day', key] });
    }, [queryClient, key]),
  );

  function open(date: string) {
    setSelected(date);
  }

  /**
   * Une demande en carte de « Demandes reçues », la même que dans la liste (décision
   * 2026-11-22-calendrier-carte-demandes-recues) : le nom du membre vers sa page, le statut, le type et les dates, le
   * dernier message et les non lues, la date ; la carte ouvre la page de la demande ; Accepter, Refuser, l'adresse.
   */
  function renderCard(item: ListItem) {
    // Chaque bouton sur toute la ligne (décision 2026-11-22-calendrier-boutons-pleine-largeur).
    return <ListItemCard key={item.id} item={item} onAction={press} fullWidthActions testID="calendar" />;
  }

  const panel = day.data;

  /**
   * Sous la grille, ce qui défile : la légende en ligne, puis le jour choisi (décision
   * 2026-12-02-calendrier-jour-selectionne) : son titre, ses demandes, ou ses offres pour toutes ses offres (décision
   * 2026-12-02-calendrier-offres-du-jour), puis la note ou « Bloquer » / « Débloquer ».
   */
  function buildDayRows(): ReactElement[] {
    const rows: ReactElement[] = [];
    if (!data) {
      return rows;
    }
    rows.push(
      <View key="legend" style={styles.legend} testID="offer-calendar-legend">
        {data.legend.map((entry) => (
          <View key={`${entry.kind}-${entry.tone}`} style={styles.legendRow}>
            {entry.kind === 'dot' ? (
              <View style={[styles.legendDot, { backgroundColor: TONE_COLORS[entry.tone] ?? TONE_COLORS.neutral }]} />
            ) : (
              <View style={[styles.legendBox, { backgroundColor: LEGEND_COLORS[entry.tone] ?? TONE_COLORS.neutral }]} />
            )}
            <ThemedText type="small">{entry.label}</ThemedText>
          </View>
        ))}
      </View>,
    );
    if (day.isPending || !panel) {
      rows.push(<ActivityIndicator key="loading" style={styles.dayLoading} testID="offer-calendar-day-loading" />);

      return rows;
    }
    rows.push(
      <ThemedText key="title" type="smallBold" accessibilityRole="header" testID="offer-calendar-day-title">
        {panel.title}
      </ThemedText>,
    );
    // Les lignes des offres d'abord, quand le serveur en sert : une offre seulement bloquée ce jour-là n'a pas de
    // demande, mais a sa ligne (décision 2026-12-02-calendrier-offres-du-jour).
    const empty = panel.offers ? panel.offers.length === 0 : (panel.entries ?? panel.items).length === 0;
    if (empty) {
      rows.push(
        <ThemedText key="empty" type="small" themeColor="textSecondary" testID="offer-calendar-day-empty">
          {panel.empty}
        </ThemedText>,
      );
    } else if (panel.offers) {
      rows.push(
        <View key="offers" style={styles.offers} testID="offer-calendar-offers">
          {panel.offers.map((offer) => (
            <CalendarOfferRow key={offer.id} offer={offer} />
          ))}
        </View>,
      );
    } else if (panel.entries) {
      // Le calendrier montre le planning, pas l'échange : une ligne d'agenda par demande (décision
      // 2026-12-02-calendrier-lignes-agenda).
      rows.push(
        <View key="entries" style={styles.entries} testID="offer-calendar-entries">
          {panel.entries.map((entry) => (
            <CalendarEntryRow key={entry.id} entry={entry} />
          ))}
        </View>,
      );
    } else {
      rows.push(...panel.items.map(renderCard));
    }
    if (panel.note) {
      rows.push(
        <ThemedText key="note" type="small" themeColor="textSecondary" testID="offer-calendar-day-note">
          {panel.note}
        </ThemedText>,
      );
    }
    if (panel.action) {
      rows.push(<ItemActionButtons key="action" actions={[panel.action]} testID="offer-calendar-day-action" onPress={press} />);
    }

    return rows;
  }
  const dayRows = buildDayRows();

  return (
    // Les icônes des cartes du jour (une croix, une corbeille) : le panneau des formulaires du calendrier, puis le
    // calendrier rechargé (décision web 2026-12-15-composant-icone-action).
    <ActionHost onSheet={setSheetLink} onDone={refresh}>
      <ThemedView style={styles.container}>
        <SafeAreaView style={styles.container} edges={embedded ? ['left', 'right'] : ['top', 'left', 'right']}>
          <BackStackProvider>
            {!embedded && <BackHeader title={data?.title ?? ''} subtitle={data?.subtitle ?? null} titleAlign={data?.title_align ?? 'center'} />}
            {calendar.isPending ? (
              <View style={styles.center}>
                <ActivityIndicator testID="offer-calendar-loading" />
              </View>
            ) : calendar.isError || !data ? (
              <View style={styles.center}>
                <ThemedText style={styles.error} accessibilityRole="alert" testID="offer-calendar-error">
                  {calendar.error instanceof NetworkError ? t('offline.message') : t('error.unknown')}
                </ThemedText>
                <Pressable accessibilityRole="button" testID="offer-calendar-retry" onPress={() => calendar.refetch()}>
                  <ThemedText type="linkPrimary">{t('form.retry')}</ThemedText>
                </Pressable>
              </View>
            ) : (
              <>
              {/* En haut, fixes : le titre et la grille, le jour choisi toujours en vue ; dessous, la légende et le jour
                  défilent (décision 2026-12-02-calendrier-sans-erreur). */}
              <View style={[styles.fixed, { maxWidth: MaxContentWidth / 2 }]} testID="offer-calendar-fixed">
                {/* Sans titre ni rien dessous (toutes ses offres) : la grille d'abord (décision 2026-12-02-calendrier-sans-titre). */}
                {(data.heading || data.composed_title || data.address || data.indication) && (
                <View style={styles.heading}>
                  {/* Le titre à la taille du texte, en gras (décision 2026-11-22-calendrier-titre-taille-texte). */}
                  {data.heading && (
                    <ThemedText accessibilityRole="header" style={[styles.centered, styles.headingText]} testID="offer-calendar-heading">
                      {data.heading}
                    </ThemedText>
                  )}
                  {/* Le titre composé, juste après le titre (décision 2026-11-22-calendrier-titre-compose). */}
                  {data.composed_title && (
                    // Petit et gris, comme sous le titre de la page d'une demande (décision 2026-11-22-calendrier-textes-comme-detail).
                    <ThemedText type="small" themeColor="textSecondary" style={styles.centered} testID="offer-calendar-composed-title">
                      {data.composed_title}
                    </ThemedText>
                  )}
                  {data.address && (
                    <ThemedText type="small" themeColor="textSecondary" style={styles.centered} testID="offer-calendar-address">
                      {data.address}
                    </ThemedText>
                  )}
                  {data.indication && (
                    <ThemedText type="small" style={[styles.centered, styles.indication]} testID="offer-calendar-indication">
                      {data.indication}
                    </ThemedText>
                  )}
                </View>
                )}
                <MonthGrid
                  testID="offer-calendar"
                  label={data.label}
                  weekdays={data.weekdays}
                  offset={data.offset}
                  cells={data.days.map((cell) => ({ ...cell, focused: cell.date === shown, today: cell.date === todayString() }))}
                  compact
                  onPress={open}
                  onPrevious={data.previous ? () => setMonth(data.previous) : null}
                  onNext={data.next ? () => setMonth(data.next) : null}
                  previousLabel={t('form.previousMonth')}
                  nextLabel={t('form.nextMonth')}
                />
              </View>
              <ScrollView style={styles.scroll} contentContainerStyle={[styles.body, { maxWidth: MaxContentWidth / 2 }]} testID="offer-calendar-scroll">
                {dayRows}
              </ScrollView>
              </>
            )}

          </BackStackProvider>
        </SafeAreaView>
        {/* Envoyé : le panneau se ferme, le message s'affiche, le mois et le jour se rechargent. */}
        <FormSheet
          link={sheetLink}
          onClose={() => setSheetLink(null)}
          onDone={(message) => {
            setSheetLink(null);
            showToast(message);
            void refresh();
          }}
          testID="calendar-form-sheet"
        />
      </ThemedView>
    </ActionHost>
  );
}

/** Aujourd'hui, `AAAA-MM-JJ`, à l'heure de l'appareil. */
function todayString(): string {
  const now = new Date();

  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

/** Le jour montré d'abord dans un mois : aujourd'hui s'il en fait partie, sinon le 1er. */
function defaultDay(month: string): string {
  const today = todayString();

  return today.startsWith(month) ? today : `${month}-01`;
}

/**
 * Une demande dans l'agenda d'un jour : un trait de la couleur de son statut, le nom, le type et les dates, le statut à
 * droite ; elle ouvre la page de la demande.
 */
function CalendarEntryRow({ entry }: { entry: OfferCalendarEntry }) {
  const theme = useTheme();
  const link = entry.link && ITEM_LINK.test(entry.link) ? entry.link : null;
  const color = entry.status ? (TONE_COLORS[entry.status.tone] ?? TONE_COLORS.neutral) : theme.backgroundSelected;

  return (
    <Pressable
      accessibilityRole={link ? 'link' : undefined}
      disabled={!link}
      onPress={() => link && openServed({ link, opens_in: entry.opens_in ?? null })}
      style={({ pressed }) => [styles.entryRow, { borderColor: theme.backgroundSelected }, pressed && styles.pressed]}
      testID={`offer-calendar-entry-${entry.id}`}>
      <View style={[styles.entryBar, { backgroundColor: color }]} testID={`offer-calendar-entry-${entry.id}-bar`} />
      <View style={styles.offerText}>
        <ThemedText type="smallBold" numberOfLines={1}>
          {entry.title}
        </ThemedText>
        {/* Les dates en entier, sur deux lignes au besoin. */}
        {entry.subtitle && (
          <ThemedText type="small" themeColor="textSecondary" numberOfLines={2}>
            {entry.subtitle}
          </ThemedText>
        )}
      </View>
      {entry.status && (
        <ThemedText type="smallBold" style={{ color }}>
          {entry.status.label}
        </ThemedText>
      )}
    </Pressable>
  );
}

/** Le lien d'une ligne d'offre : son calendrier, sur un jour. */
const OFFER_LINK = /^\/offers\/\d+\/calendar\?day=\d{4}-\d{2}-\d{2}$/;

/** Une offre un jour donné : sa photo, son titre, son titre composé, ses pastilles ; elle ouvre son calendrier sur ce jour. */
function CalendarOfferRow({ offer }: { offer: OfferCalendarDayOffer }) {
  const theme = useTheme();
  const link = OFFER_LINK.test(offer.link) ? offer.link : null;

  return (
    <Pressable
      accessibilityRole={link ? 'link' : undefined}
      disabled={!link}
      onPress={() => link && openServed({ link, opens_in: offer.opens_in ?? null })}
      style={({ pressed }) => [styles.offerRow, { borderColor: theme.backgroundSelected }, pressed && styles.pressed]}
      testID={`offer-calendar-offer-${offer.id}`}>
      {offer.image ? (
        <Image source={{ uri: offer.image }} style={styles.offerImage} contentFit="cover" />
      ) : (
        <View style={[styles.offerImage, { backgroundColor: theme.backgroundElement }]} />
      )}
      {/* Les textes en entier, sur plusieurs lignes au besoin (« ne pas tronquer les textes »). */}
      <View style={styles.offerText}>
        <ThemedText type="smallBold" testID={`offer-calendar-offer-${offer.id}-title`}>
          {offer.title}
        </ThemedText>
        {offer.subtitle && (
          <ThemedText type="small" themeColor="textSecondary" testID={`offer-calendar-offer-${offer.id}-subtitle`}>
            {offer.subtitle}
          </ThemedText>
        )}
        <View style={styles.offerTags}>
          {offer.tags.map((tag) => (
            <StatusTag key={tag.label} tag={tag} testID={`offer-calendar-offer-${offer.id}-tag`} />
          ))}
        </View>
      </View>
      {link && <SymbolView name={{ ios: 'chevron.right', android: 'chevron_right', web: 'chevron_right' }} size={14} tintColor={theme.textSecondary} />}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  headingText: { fontWeight: '700' },
  container: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: Spacing.two, padding: Spacing.four },
  error: { color: ERROR_COLOR },
  body: { width: '100%', alignSelf: 'center', padding: Spacing.four, gap: Spacing.four },
  fixed: { width: '100%', alignSelf: 'center', paddingHorizontal: Spacing.four, paddingTop: Spacing.three, gap: Spacing.two },
  scroll: { flex: 1 },
  offers: { gap: Spacing.two },
  entries: { gap: Spacing.two },
  entryRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three, paddingVertical: Spacing.two, paddingRight: Spacing.three, borderWidth: 1, borderRadius: 12, overflow: 'hidden' },
  entryBar: { width: 4, alignSelf: 'stretch' },
  offerRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three, padding: Spacing.two, borderWidth: 1, borderRadius: 12 },
  offerImage: { width: 56, height: 56, borderRadius: 8 },
  offerText: { flex: 1, gap: 2 },
  offerTags: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.one, marginTop: Spacing.one },
  pressed: { opacity: 0.6 },
  heading: { gap: Spacing.one, alignItems: 'center' },
  centered: { textAlign: 'center' },
  indication: { paddingTop: Spacing.one },
  // La légende en ligne, sous la grille (décision 2026-12-02-calendrier-jour-selectionne).
  legend: { flexDirection: 'row', flexWrap: 'wrap', columnGap: Spacing.three, rowGap: Spacing.two },
  dayLoading: { padding: Spacing.four },
  legendRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  legendBox: { width: 18, height: 18, borderRadius: 4 },
  legendDot: { width: 8, height: 8, borderRadius: 4, marginHorizontal: 5 },
});
