import { SymbolView, type SFSymbol } from 'expo-symbols';
import { StyleSheet, View } from 'react-native';

import { ActionIcon, type ServedAction } from '@/shared/components/ActionIcon';
import { ThemedText } from '@/shared/theme/components/themed-text';
import { useTheme } from '@/shared/theme/hooks/use-theme';

/** Une icône servie dans la barre du haut : sa clé, son icône, son libellé (accessibilité), ses non lues. */
export type ServedBarAction = ServedAction & { key: string; icon: { ios: string; android: string }; badge?: number | null };

/**
 * L'icône servie dans la barre du haut d'une page ou d'une liste (« Discussion » d'une demande, décision
 * 2026-12-08-discussion-dans-la-barre ; « + » de « Mes packs », décision web 2026-12-19-mes-packs-icone-plus) : une
 * pastille ronde comme le menu ⋮, qui fait ce que le serveur décrit (`ActionIcon`, décision web
 * 2026-12-15-composant-icone-action) ; ses non lues en pastille de couleur.
 */
export function BarAction({ action, testID }: { action: ServedBarAction; testID: string }) {
  const theme = useTheme();
  const badge = action.badge && action.badge > 0 ? action.badge : null;

  return (
    <ActionIcon
      action={action}
      accessibilityLabel={badge ? `${action.label} (${badge})` : action.label}
      style={({ pressed }) => [styles.barAction, { backgroundColor: theme.background, shadowColor: theme.text }, pressed && styles.pressed]}
      testID={testID}>
      <SymbolView name={{ ios: action.icon.ios as SFSymbol, android: action.icon.android as never, web: action.icon.android as never }} size={18} tintColor={theme.text} />
      {badge && (
        <View style={[styles.barBadge, { backgroundColor: theme.primary }]} testID={`${testID}-badge`}>
          <ThemedText type="smallBold" style={[styles.barBadgeText, { color: theme.background }]}>
            {badge > 99 ? '99+' : String(badge)}
          </ThemedText>
        </View>
      )}
    </ActionIcon>
  );
}

const styles = StyleSheet.create({
  barAction: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 2,
    shadowOpacity: 0.15,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 1 },
  },
  barBadge: { position: 'absolute', top: -6, right: -6, minWidth: 18, height: 18, borderRadius: 9, paddingHorizontal: 4, alignItems: 'center', justifyContent: 'center' },
  barBadgeText: { fontSize: 11, lineHeight: 14 },
  pressed: { opacity: 0.6 },
});
