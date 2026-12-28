import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/shared/theme/components/themed-text';
import { useTheme } from '@/shared/theme/hooks/use-theme';
import { Spacing } from '@/shared/theme/theme';

import type { FormStepSummary as Summary } from '../types';

/**
 * Ce que le serveur a tiré de l'étape précédente, à lire en tête de la suivante (« Récapitulatif », contrat web
 * 2026-12-28-total-avant-envoi) : un texte, puis des lignes « libellé … valeur » déjà écrites ; l'app ne calcule rien.
 */
export function FormStepSummary({ summary }: { summary: Summary }) {
  const theme = useTheme();

  return (
    <View style={styles.block} testID="form-step-summary">
      {summary.text ? <ThemedText testID="form-step-summary-text">{summary.text}</ThemedText> : null}
      {summary.lines.map((line, index) => (
        // Lue d'un trait : « Total, 257 500 FCFA ».
        <View key={index} accessible style={[styles.line, line.strong && [styles.strongLine, { borderTopColor: `${theme.textSecondary}66` }]]} testID={`form-step-summary-line-${index}`}>
          <ThemedText style={[styles.label, line.strong && styles.strong]}>{line.label}</ThemedText>
          <ThemedText style={[styles.value, line.strong && styles.strong]}>{line.value}</ThemedText>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  block: { gap: Spacing.two },
  line: { flexDirection: 'row', justifyContent: 'space-between', gap: Spacing.three },
  strongLine: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: Spacing.two },
  // Trop long pour l'écran (une date et son heure), l'un ou l'autre passe à la ligne ; un montant a des espaces insécables.
  label: { flexGrow: 1, flexShrink: 1 },
  value: { flexShrink: 1, textAlign: 'right' },
  strong: { fontWeight: '700' },
});
