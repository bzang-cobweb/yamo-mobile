import { SymbolView } from 'expo-symbols';
import { useState, type ReactElement } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ProfileScreenShell } from '@/features/auth/screens/ProfileFormScreen';
import { ProfileListScreen } from '@/features/auth/screens/ProfileListScreen';
import { NotificationsScreen } from '@/features/notification/screens/NotificationsScreen';
import { ThemedView } from '@/shared/theme/components/themed-view';
import { useTheme } from '@/shared/theme/hooks/use-theme';
import { Spacing } from '@/shared/theme/theme';

import { useListDefinition } from '../hooks/useListDefinition';
import type { ListSectionTab } from '../types';
import { useListFilters } from '../utils/filters';

/**
 * Les écrans de l'app qu'un onglet de la barre de section peut montrer, par leur nom servi (`screen`) : chacun reçoit
 * le nom de ses filtres et ceux que le serveur impose. Un nom inconnu de cette version de l'app : l'onglet n'est pas
 * proposé.
 */
const SECTION_SCREENS: Record<string, (tab: ListSectionTab, filtersName: string) => ReactElement> = {
  notifications: (tab, filtersName) => <NotificationsScreen filtersName={filtersName} fixedFilter={tab.filter} />,
};

/**
 * Une liste servie et, si elle en sert une (`section_tabs`), sa barre fixe en bas (« Mes offres » et les notifications
 * de ses offres, décision 2026-12-02-barre-mes-offres) : chaque onglet montre, sur place, une liste servie ou un écran
 * de l'app nommé, avec ses filtres déjà choisis. Sans barre servie : la liste seule, comme avant.
 */
export function ListSection({ list }: { list: string }) {
  const filters = useListFilters(list).values;
  const definition = useListDefinition(list, '', filters);
  const tabs = (definition.data?.section_tabs ?? []).filter((tab) => tab.list || (tab.screen && tab.screen in SECTION_SCREENS));
  const [current, setCurrent] = useState<string | null>(null);
  const selected = tabs.find((tab) => tab.key === current) ?? tabs.find((tab) => tab.list === list) ?? tabs[0];

  if (tabs.length < 2 || selected === undefined) {
    return <ProfileListScreen list={list} />;
  }

  return (
    <View style={styles.fill}>
      <View style={styles.fill} testID={`list-section-${selected.key}`}>
        {selected.list ? (
          <ProfileListScreen key={selected.list} list={selected.list} />
        ) : (
          <ProfileScreenShell title={selected.label} scrolls={false}>
            {SECTION_SCREENS[selected.screen ?? '']?.(selected, `${list}:${selected.key}`)}
          </ProfileScreenShell>
        )}
      </View>
      <SectionTabBar tabs={tabs} selected={selected.key} onSelect={setCurrent} />
    </View>
  );
}

/** La barre fixe en bas : les icônes servies, l'onglet ouvert dans la couleur principale ; le libellé pour les lecteurs d'écran. */
function SectionTabBar({ tabs, selected, onSelect }: { tabs: ListSectionTab[]; selected: string; onSelect: (key: string) => void }) {
  const theme = useTheme();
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
            accessibilityLabel={tab.label}
            accessibilityState={{ selected: active }}
            onPress={() => onSelect(tab.key)}
            style={({ pressed }) => [styles.tab, pressed && styles.pressed]}>
            <SymbolView
              name={{ ios: tab.icon.ios, android: tab.icon.android, web: tab.icon.android } as never}
              tintColor={active ? theme.primary : theme.textSecondary}
              size={26}
            />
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
});
