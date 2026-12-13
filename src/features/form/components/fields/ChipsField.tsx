import { Pressable, ScrollView, StyleSheet } from 'react-native';

import { ThemedText } from '@/shared/theme/components/themed-text';
import { useTheme } from '@/shared/theme/hooks/use-theme';
import { Spacing } from '@/shared/theme/theme';

import type { FieldProps, FormFieldDefinition } from '../../types';
import { FieldShell } from '../FieldShell';

/**
 * Choix multiples en puces, sur une ligne qui défile (décision 2026-11-26-filtres-en-puces) : chaque option est
 * une puce bordée aux coins arrondis ; un appui la choisit ou la retire. Choisie, elle passe en fond noir, texte
 * blanc (les couleurs du texte et du fond du thème, inversées). La valeur est la liste des options choisies.
 * Une puce choisie ou plus : leur nombre entre parenthèses après le libellé, « Statut (2) » (décision
 * 2026-11-26-puces-nombre-choisi).
 */
export function ChipsField({ field, value, onChange, error, disabled }: FieldProps<string[]>) {
  function toggle(option: string) {
    onChange(value.includes(option) ? value.filter((item) => item !== option) : [...value, option]);
  }

  const labelled = field.label !== null && value.length > 0 ? { ...field, label: `${field.label} (${value.length})` } : field;

  return (
    <FieldShell field={labelled} error={error}>
      <ChipRow field={field} isSelected={(option) => value.includes(option)} onPress={toggle} disabled={disabled} role="checkbox" />
    </FieldShell>
  );
}

/**
 * La rangée de puces qui défile, commune aux choix multiples et aux boutons radio en puces (`display: chips`,
 * décision 2026-12-12-radios-en-puces).
 */
export function ChipRow({
  field,
  isSelected,
  onPress,
  disabled,
  role,
}: {
  field: FormFieldDefinition;
  isSelected: (option: string) => boolean;
  onPress: (option: string) => void;
  disabled?: boolean;
  role: 'checkbox' | 'radio';
}) {
  const theme = useTheme();

  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={styles.row}
      accessibilityRole={role === 'radio' ? 'radiogroup' : undefined}
      accessibilityLabel={field.label ?? field.name}
      testID={`field-${field.name}-chips`}>
      {field.options.map((option) => {
        const selected = isSelected(option.value);

        return (
          <Pressable
            key={option.value}
            testID={`field-${field.name}-option-${option.value}`}
            accessibilityRole={role}
            accessibilityState={{ checked: selected, disabled }}
            disabled={disabled}
            onPress={() => onPress(option.value)}
            style={[
              styles.chip,
              { borderColor: selected ? theme.text : theme.backgroundSelected },
              selected && { backgroundColor: theme.text },
            ]}>
            <ThemedText type="small" style={selected ? { color: theme.background } : undefined}>
              {option.label}
            </ThemedText>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  row: { gap: Spacing.two },
  chip: { borderWidth: 1, borderRadius: 999, paddingHorizontal: Spacing.three, paddingVertical: Spacing.two },
});
