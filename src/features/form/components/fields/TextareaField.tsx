import { StyleSheet, TextInput } from 'react-native';

import { ThemedText } from '@/shared/theme/components/themed-text';
import { useTheme } from '@/shared/theme/hooks/use-theme';

import type { FieldProps } from '../../types';
import { FieldShell } from '../FieldShell';
import { useInputStyle } from './inputStyle';

/**
 * Texte sur plusieurs lignes, d'une hauteur fixe : un texte long défile dans le champ (décision web
 * 2026-12-09-textarea-hauteur-fixe). Avec un nombre maximal de caractères (`max_length`,
 * envoyé par l'API), la saisie s'arrête à la limite et un compteur « n / N » suit. En lecture seule, il garde son cadre, le
 * texte en gris : un texte long s'y fait défiler (décision web 2027-01-01-titres-des-signalements).
 */
export function TextareaField({ field, value, onChange, error, disabled }: FieldProps<string>) {
  const inputStyle = useInputStyle(Boolean(error));
  const theme = useTheme();
  // À lire seulement : ni limite ni compteur.
  const maxLength = field.readonly ? undefined : (field.max_length ?? undefined);

  return (
    <FieldShell field={field} error={error}>
      <TextInput
        testID={`field-${field.name}`}
        accessibilityLabel={field.label ?? field.name}
        style={[inputStyle, styles.textarea, field.readonly && { color: theme.textSecondary }]}
        value={value}
        onChangeText={onChange}
        placeholder={field.placeholder ?? undefined}
        maxLength={maxLength}
        multiline
        scrollEnabled
        textAlignVertical="top"
        editable={!disabled}
      />
      {maxLength !== undefined && (
        <ThemedText type="small" themeColor="textSecondary" style={styles.counter} testID={`field-${field.name}-counter`}>
          {`${(value ?? '').length} / ${maxLength}`}
        </ThemedText>
      )}
    </FieldShell>
  );
}

const styles = StyleSheet.create({
  // Environ quatre lignes ; au-delà, le texte défile dans le champ.
  textarea: { height: 120 },
  counter: { textAlign: 'right' },
});
