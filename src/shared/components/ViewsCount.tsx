import { SymbolView } from 'expo-symbols';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { ThemedText } from '@/shared/theme/components/themed-text';
import { useTheme } from '@/shared/theme/hooks/use-theme';
import { Spacing } from '@/shared/theme/theme';

/** Les vues, servies par l'API : le nombre, et le libellé lu par les lecteurs d'écran (« 12 vues »). */
/** `beside_rating` : à droite des étoiles, sur leur ligne (« Mes offres », décision 2026-12-02-mes-offres-adresse-vues). */
/** `count_text` : le nombre abrégé par le serveur, « 1,2 K » (décision web 2026-12-29-nombres-en-k) ; absent : `count`. */
export type Views = { count: number; count_text?: string; label: string; beside_rating?: boolean };

/**
 * Un œil suivi du nombre de vues, en gris (décision 2026-11-25-vues-oeil) ; les lecteurs d'écran lisent « 12 vues ».
 * `compact` : plus petit, sur les cartes à image de côté (« Mes partenaires », décision 2026-11-25-vues-cartes-partenaires).
 */
export function ViewsCount({
  views,
  testID,
  style,
  compact = false,
  icon = 'eye',
  pill = false,
}: {
  views: Views;
  testID?: string;
  style?: StyleProp<ViewStyle>;
  compact?: boolean;
  /** `heart` : les membres qui l'ont gardée dans une liste (« Mes offres », décision 2026-12-02-mes-offres-avis-favoris). */
  /** `tap` : les clics sur son lien (« Mes partenaires », décision 2026-12-03-mes-partenaires-clics). */
  icon?: 'eye' | 'heart' | 'tap';
  /** En pastille, sur un fond gris clair, comme une étiquette (« Mes offres », demande du 2026-12-02). */
  pill?: boolean;
}) {
  const theme = useTheme();

  // Une réponse d'une autre forme (une ancienne réponse gardée en cache, qui donnait « 12 vues ») : rien plutôt qu'une erreur.
  if (typeof views !== 'object' || views === null || typeof views.count !== 'number') {
    return null;
  }

  return (
    <View style={[styles.row, pill && [STAT_PILL, { backgroundColor: theme.backgroundElement }], style]} accessible accessibilityLabel={views.label} testID={testID}>
      <SymbolView
        name={ICONS[icon]}
        tintColor={theme.textSecondary}
        size={compact ? 13 : 16}
      />
      <ThemedText type="small" themeColor="textSecondary" style={compact && styles.compact} testID={testID ? `${testID}-count` : undefined}>
        {views.count_text ?? views.count.toLocaleString()}
      </ThemedText>
    </View>
  );
}

const ICONS = {
  eye: { ios: 'eye', android: 'visibility', web: 'visibility' },
  heart: { ios: 'heart', android: 'favorite_border', web: 'favorite_border' },
  tap: { ios: 'hand.tap', android: 'touch_app', web: 'touch_app' },
} as const;

/** Une statistique en pastille (la note, les vues, les favoris de « Mes offres ») : la forme des étiquettes de statut. */
export const STAT_PILL = { paddingHorizontal: Spacing.two, paddingVertical: 2, borderRadius: 10 } as const;

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.one },
  compact: { fontSize: 12, lineHeight: 16 },
});
