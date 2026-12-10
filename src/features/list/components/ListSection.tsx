import { SymbolView } from 'expo-symbols';
import { useFocusEffect } from 'expo-router';
import { useCallback, useState, type ReactElement } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ProfileScreenShell } from '@/features/auth/screens/ProfileFormScreen';
import { ProfileListScreen } from '@/features/auth/screens/ProfileListScreen';
import { OfferCalendarScreen } from '@/features/offer/screens/OfferCalendarScreen';
import { useI18n } from '@/shared/i18n/I18nContext';
import { ThemedText } from '@/shared/theme/components/themed-text';
import { ThemedView } from '@/shared/theme/components/themed-view';
import { useTheme } from '@/shared/theme/hooks/use-theme';
import { Spacing } from '@/shared/theme/theme';

import { useListDefinition } from '../hooks/useListDefinition';
import type { ListSectionTab } from '../types';
import { setFilterValues, useListFilters } from '../utils/filters';

/**
 * Les écrans de l'app qu'un onglet de la barre de section peut montrer, par leur nom servi (`screen`) : chacun reçoit
 * le nom de ses filtres et ceux que le serveur impose. Un nom inconnu de cette version de l'app : l'onglet n'est pas
 * proposé.
 */
const SECTION_SCREENS: Record<string, (tab: ListSectionTab, filtersName: string) => ReactElement> = {
  // Le calendrier de toutes ses offres, à l'adresse servie (décision 2026-12-02-calendrier-mes-offres).
  calendar: (tab) => (tab.endpoint ? <OfferCalendarScreen endpoint={tab.endpoint} embedded /> : <></>),
};

/**
 * Une liste servie et, si elle en sert une (`section_tabs`), sa barre fixe en bas (« Mes offres », son calendrier et les
 * messages de ses offres, décisions 2026-12-02-barre-mes-offres et 2026-12-09-contrat-sans-notifications) : chaque onglet montre, sur place, une liste servie ou un écran
 * de l'app nommé, avec ses filtres déjà choisis. Sans barre servie : la liste seule, comme avant.
 */
export function ListSection({ list }: { list: string }) {
  const filters = useListFilters(list).values;
  const definition = useListDefinition(list, '', filters);
  const tabs = (definition.data?.section_tabs ?? []).filter((tab) => tab.list || (tab.screen && tab.screen in SECTION_SCREENS));
  const [current, setCurrent] = useState<string | null>(null);
  const { reload } = definition;

  // Le point d'un onglet suit ce qui a été lu : la barre se recharge au retour sur la page (une notification ouverte)
  // et à chaque changement d'onglet (décision 2026-12-02-pastille-barre-mes-offres).
  useFocusEffect(
    useCallback(() => {
      void reload();
    }, [reload]),
  );

  function select(key: string) {
    // Les filtres servis de l'onglet (le rôle de « Mes avis ») avant d'ouvrir sa liste.
    const tab = tabs.find((candidate) => candidate.key === key);
    if (tab?.list && Object.keys(tab.filter ?? {}).length > 0) {
      setFilterValues(tab.list, tab.filter);
    }
    setCurrent(key);
    void reload();
  }
  // L'onglet de la liste elle-même (« Mes offres ») : celui d'ouverture.
  const home = tabs.find((tab) => tab.list === list) ?? tabs[0];
  const selected = tabs.find((tab) => tab.key === current) ?? home;

  if (tabs.length < 2 || selected === undefined || home === undefined) {
    return <ProfileListScreen list={list} />;
  }

  // En haut, au-dessus de la recherche, des boutons libellés (« À donner », « Donnés », « Reçus ») : la liste de
  // l'onglet ouvert, sans barre en bas (décision web 2026-12-10-avis-onglets-en-haut).
  if (definition.data?.section_tabs_position === 'top' && selected.list) {
    return (
      <View style={styles.fill} testID={`list-section-${selected.key}`}>
        <ProfileListScreen key={selected.list} list={selected.list} top={<SectionTabsRow tabs={tabs} selected={selected.key} onSelect={select} />} />
      </View>
    );
  }

  return (
    <View style={styles.fill}>
      <View style={styles.fill} testID={`list-section-${selected.key}`}>
        {selected.list ? (
          <ProfileListScreen key={selected.list} list={selected.list} />
        ) : (
          <ProfileScreenShell title={selected.label} scrolls={false}>
            {/* Le retour de l'en-tête ferme l'écran, vers « Mon espace », depuis tout onglet (décision
                2026-12-06-retour-onglets-vers-mon-espace). */}
            {SECTION_SCREENS[selected.screen ?? '']?.(selected, `${list}:${selected.key}`)}
          </ProfileScreenShell>
        )}
      </View>
      <SectionTabBar tabs={tabs} selected={selected.key} onSelect={select} />
    </View>
  );
}

/** Les onglets en boutons libellés, sur une ligne au-dessus de la recherche ; l'ouvert plein, dans la couleur principale ; un point s'il y a du nouveau. */
function SectionTabsRow({ tabs, selected, onSelect }: { tabs: ListSectionTab[]; selected: string; onSelect: (key: string) => void }) {
  const theme = useTheme();
  const { t } = useI18n();
  const unreadLabel = t('notifications.unread');

  return (
    <View style={styles.row} accessibilityRole="tablist" testID="list-section-row">
      {tabs.map((tab) => {
        const active = tab.key === selected;

        return (
          <Pressable
            key={tab.key}
            testID={`list-section-tab-${tab.key}`}
            accessibilityRole="tab"
            accessibilityLabel={tab.dot ? `${tab.label}, ${unreadLabel}` : tab.label}
            accessibilityState={{ selected: active }}
            onPress={() => onSelect(tab.key)}
            style={({ pressed }) => [
              styles.pill,
              active ? { backgroundColor: theme.primary, borderColor: theme.primary } : { borderColor: theme.backgroundSelected },
              pressed && styles.pressed,
            ]}>
            <ThemedText type="small" style={active ? { color: theme.background } : undefined}>
              {tab.label}
            </ThemedText>
            {tab.dot && <View testID={`list-section-tab-${tab.key}-dot`} style={[styles.pillDot, { backgroundColor: active ? theme.background : theme.primary }]} />}
          </Pressable>
        );
      })}
    </View>
  );
}

/** La barre fixe en bas : les icônes servies, l'onglet ouvert dans la couleur principale ; le libellé pour les lecteurs d'écran. */
function SectionTabBar({ tabs, selected, onSelect }: { tabs: ListSectionTab[]; selected: string; onSelect: (key: string) => void }) {
  const theme = useTheme();
  const { t } = useI18n();
  const unreadLabel = t('notifications.unread');
  const insets = useSafeAreaInsets();

  return (
    <ThemedView style={[styles.bar, { borderTopColor: theme.backgroundSelected, paddingBottom: Math.max(insets.bottom, Spacing.two) }]} testID="list-section-bar">
      {tabs.map((tab) => {
        const active = tab.key === selected;

        return (
          <Pressable
            key={tab.key}
            testID={`list-section-tab-${tab.key}`}
            accessibilityRole="tab"
            accessibilityLabel={tab.dot ? `${tab.label}, ${unreadLabel}` : tab.label}
            accessibilityState={{ selected: active }}
            onPress={() => onSelect(tab.key)}
            style={({ pressed }) => [styles.tab, pressed && styles.pressed]}>
            <View>
              <SymbolView
                name={{ ios: tab.icon.ios, android: tab.icon.android, web: tab.icon.android } as never}
                tintColor={active ? theme.primary : theme.textSecondary}
                size={26}
              />
              {/* Le même point que la cloche des onglets de l'app : sans chiffre, sur le coin haut droit. */}
              {tab.dot && (
                <View testID={`list-section-tab-${tab.key}-dot`} style={[styles.dot, { backgroundColor: theme.primary, borderColor: theme.background }]} />
              )}
            </View>
          </Pressable>
        );
      })}
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  bar: { flexDirection: 'row', borderTopWidth: StyleSheet.hairlineWidth, paddingTop: Spacing.two },
  tab: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: Spacing.one },
  pressed: { opacity: 0.6 },
  // Plus près de la barre du haut, plus d'air avant la recherche (demande du 2026-12-10).
  row: { flexDirection: 'row', gap: Spacing.two, marginTop: -Spacing.two, marginBottom: Spacing.two },
  pill: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: Spacing.one, borderWidth: 1, borderRadius: 999, paddingVertical: Spacing.two },
  pillDot: { width: 8, height: 8, borderRadius: 4 },
  // Un point de 10, bordé du fond pour se détacher de l'icône, comme celui de l'onglet Notifications.
  dot: { position: 'absolute', top: 0, right: 0, width: 10, height: 10, borderRadius: 5, borderWidth: 1.5 },
});
