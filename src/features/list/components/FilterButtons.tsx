import { Pressable, ScrollView, StyleSheet } from 'react-native';

import type { FormFieldDefinition } from '@/features/form/types';
import { ThemedText } from '@/shared/theme/components/themed-text';
import { useTheme } from '@/shared/theme/hooks/use-theme';
import { Spacing } from '@/shared/theme/theme';

/**
 * Un filtre servi en boutons au-dessus de la recherche (`placement: 'top'`, « Avis en attente », « Vos avis », « Avis sur
 * vous », décision web 2026-12-10-avis-filtre-en-haut) : une option par bouton, la choisie pleine dans la couleur
 * principale ; un toucher choisit l'option, la liste se recharge sur place. Les boutons se partagent la largeur ; s'ils
 * ne tiennent pas (petit écran, libellé long, plus d'options), la ligne défile de côté, chacun à la largeur de son texte.
 */
export function FilterButtons({ field, value, onChoose }: { field: FormFieldDefinition; value: string | null; onChoose: (value: string) => void }) {
  const theme = useTheme();
  const options = field.options ?? [];
  // Rien de choisi : l'option par défaut servie, sinon la première.
  const selected = value ?? (typeof field.default === 'string' ? field.default : (options[0]?.value ?? null));

  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      style={styles.scroll}
      contentContainerStyle={styles.row}
      accessibilityRole="tablist"
      accessibilityLabel={field.label ?? undefined}
      testID={`list-filter-buttons-${field.name}`}>
      {options.map((option) => {
        const active = option.value === selected;

        return (
          <Pressable
            key={option.value}
            testID={`list-filter-button-${field.name}-${option.value}`}
            accessibilityRole="tab"
            accessibilityLabel={option.label}
            accessibilityState={{ selected: active }}
            onPress={() => onChoose(option.value)}
            style={({ pressed }) => [
              styles.button,
              active ? { backgroundColor: theme.primary, borderColor: theme.primary } : { borderColor: theme.backgroundSelected },
              pressed && styles.pressed,
            ]}>
            <ThemedText type="small" style={active ? { color: theme.background } : undefined} numberOfLines={1}>
              {option.label}
            </ThemedText>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  // Plus près de la barre du haut, plus d'air avant la recherche (demande du 2026-12-10).
  // Jusqu'aux bords de l'écran en défilant (la marge de la page, reprise à l'intérieur) : un bouton coupé l'est au bord
  // du téléphone, pas au milieu de la marge (demande du 2026-12-10).
  scroll: { flexGrow: 0, marginTop: -Spacing.two, marginBottom: Spacing.two, marginHorizontal: -Spacing.four },
  // Toute la largeur quand ils tiennent (chacun grandit) ; au-delà, ils gardent la largeur de leur texte et défilent.
  row: { flexGrow: 1, gap: Spacing.two, paddingHorizontal: Spacing.four },
  button: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderRadius: 999, paddingVertical: Spacing.two, paddingHorizontal: Spacing.three },
  pressed: { opacity: 0.6 },
});
