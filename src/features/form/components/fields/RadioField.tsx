import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/shared/theme/components/themed-text';
import { useTheme } from '@/shared/theme/hooks/use-theme';
import { Spacing } from '@/shared/theme/theme';

import type { FieldProps } from '../../types';
import { FieldShell } from '../FieldShell';
import { CHECKBOX_GROUP_MAX_HEIGHT } from './CheckboxGroupField';
import { ChipRow } from './ChipsField';

/**
 * Boutons radio : une option parmi toutes, toutes visibles. `display: cards` (servi par l'API) : une carte par option,
 * son libellé en gras, son complément dessous (le prix d'un abonnement), le rond à droite, la carte choisie entourée de
 * la couleur principale (décision 2026-12-04-abonnements-en-cartes). Sans cartes, comme les cases multiples : une hauteur
 * au plus, au-delà la liste défile dans un cadre bordé (décision 2026-12-06-radios-hauteur-fixe).
 */
export function RadioField({ field, value, onChange, error, disabled }: FieldProps<string>) {
  const theme = useTheme();
  const cards = field.display === 'cards';

  // En puces qui défilent, comme les choix multiples, une seule choisie (décision 2026-12-12-radios-en-puces).
  if (field.display === 'chips') {
    return (
      <FieldShell field={field} error={error}>
        <ChipRow
          field={field}
          role="radio"
          isSelected={(option) => option === value}
          // Facultatif : un second toucher sur la puce choisie la retire (décision 2026-11-21-choix-facultatif-effacable).
          onPress={(option) => onChange(option === value && !field.required ? '' : option)}
          disabled={disabled}
        />
      </FieldShell>
    );
  }

  const group = (
    <View accessibilityRole="radiogroup" accessibilityLabel={field.label ?? field.name} style={cards ? styles.cards : styles.group}>
      {field.options.map((option) => {
        const checked = option.value === value;
        const ringColor = cards && checked ? theme.primary : theme.text;
        const circle = (
          <View style={[styles.circle, { borderColor: ringColor }]}>
            {checked && <View style={[styles.dot, { backgroundColor: ringColor }]} />}
          </View>
        );

        return (
          <Pressable
            key={option.value}
            testID={`field-${field.name}-option-${option.value}`}
            accessibilityRole="radio"
            accessibilityLabel={cards && option.hint ? `${option.label}, ${option.hint}` : undefined}
            accessibilityState={{ checked, disabled }}
            disabled={disabled}
            // Facultatif : un second toucher sur l'option cochée la décoche (décision 2026-11-21-choix-facultatif-effacable).
            onPress={() => onChange(checked && !field.required ? '' : option.value)}
            style={({ pressed }) =>
              cards
                ? [styles.card, { borderColor: checked ? theme.primary : theme.backgroundSelected, backgroundColor: theme.background }, pressed && styles.pressed]
                : styles.row
            }>
            {cards ? (
              <>
                <View style={styles.cardText}>
                  <ThemedText type="smallBold">{option.label}</ThemedText>
                  {option.hint ? (
                    <ThemedText type="small" themeColor="textSecondary" testID={`field-${field.name}-option-${option.value}-hint`}>
                      {option.hint}
                    </ThemedText>
                  ) : null}
                </View>
                {circle}
              </>
            ) : (
              <>
                {circle}
                <ThemedText>{option.label}</ThemedText>
              </>
            )}
          </Pressable>
        );
      })}
    </View>
  );

  return (
    <FieldShell field={field} error={error}>
      {cards ? (
        group
      ) : (
        <ScrollView
          style={[styles.frame, { borderColor: theme.backgroundSelected }]}
          contentContainerStyle={styles.frameContent}
          nestedScrollEnabled
          persistentScrollbar
          keyboardShouldPersistTaps="handled"
          testID={`field-${field.name}-list`}>
          {group}
        </ScrollView>
      )}
    </FieldShell>
  );
}

const styles = StyleSheet.create({
  group: { gap: Spacing.two },
  // Le même cadre que les cases multiples (CheckboxGroupField).
  frame: { maxHeight: CHECKBOX_GROUP_MAX_HEIGHT, borderWidth: 1, borderRadius: 8, flexGrow: 0 },
  frameContent: { padding: Spacing.three },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  circle: { width: 20, height: 20, borderRadius: 10, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  dot: { width: 10, height: 10, borderRadius: 5 },
  // En cartes : l'une sous l'autre, chacune bordée ; la choisie, de la couleur principale (même épaisseur : rien ne bouge).
  cards: { gap: Spacing.two },
  card: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three, borderWidth: 2, borderRadius: 12, paddingVertical: Spacing.three, paddingHorizontal: Spacing.three },
  cardText: { flex: 1, gap: Spacing.half },
  pressed: { opacity: 0.7 },
});
