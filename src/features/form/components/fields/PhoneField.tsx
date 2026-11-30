import { useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import { useI18n } from '@/shared/i18n/I18nContext';
import { ThemedText } from '@/shared/theme/components/themed-text';
import { useTheme } from '@/shared/theme/hooks/use-theme';
import { Spacing } from '@/shared/theme/theme';

import type { FieldProps } from '../../types';
import { FieldShell } from '../FieldShell';
import { useInputStyle } from './inputStyle';
import { OptionsModal } from './OptionsModal';

/**
 * Téléphone : sur une ligne, le pays (son indicatif) puis le numéro. Le pays se
 * choisit parmi les options (pays actifs, indicatif en `hint`) ; l'API vérifie le
 * numéro selon ce pays. Valeurs : `<nom>` (numéro) et `<nom>_country` (code ISO).
 * Un seul pays actif : il est choisi d'office et verrouillé (`countryLocked`).
 */
export function PhoneField({ field, value, onChange, error, disabled, country, onCountryChange, countryLocked = false }: FieldProps<string>) {
  const { t } = useI18n();
  const theme = useTheme();
  const inputStyle = useInputStyle(Boolean(error), Boolean(field.readonly));
  const [open, setOpen] = useState(false);
  const selected = field.options.find((option) => option.value === country);
  // Un numéro international de ce pays (un identifiant mémorisé, « +41791234567 ») s'affiche sans son indicatif, déjà
  // montré à côté (décision 2026-11-30-connexion-et-inscription-separees).
  const shown = selected?.hint && value?.startsWith(selected.hint) ? value.slice(selected.hint.length).trim() : value;

  return (
    <FieldShell field={field} error={error}>
      <View style={styles.row}>
        <Pressable
          testID={`field-${field.name}-country`}
          accessibilityRole="button"
          accessibilityLabel={selected?.label ?? t('form.selectPlaceholder')}
          accessibilityState={{ disabled: disabled || countryLocked }}
          disabled={disabled || countryLocked}
          onPress={() => setOpen(true)}
          style={[inputStyle, styles.country, countryLocked && styles.readonly]}>
          <ThemedText themeColor={selected ? 'text' : 'textSecondary'}>
            {selected ? `${selected.value} ${selected.hint ?? ''}`.trim() : '+'}
          </ThemedText>
        </Pressable>
        <TextInput
          testID={`field-${field.name}`}
          accessibilityLabel={field.label ?? field.name}
          value={shown}
          onChangeText={onChange}
          editable={!disabled}
          placeholder={field.placeholder ?? undefined}
          placeholderTextColor={theme.textSecondary}
          keyboardType="phone-pad"
          textContentType="telephoneNumber"
          autoComplete="tel"
          style={[inputStyle, styles.number, disabled && styles.readonly]}
        />
      </View>
      <OptionsModal
        visible={open}
        title={field.label}
        options={field.options}
        selected={country ?? ''}
        onSelect={(code) => onCountryChange?.(code)}
        onClose={() => setOpen(false)}
        testIDPrefix={`field-${field.name}-country`}
      />
    </FieldShell>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: Spacing.two },
  country: { minWidth: 92, justifyContent: 'center' },
  number: { flex: 1 },
  readonly: { opacity: 0.7 },
});
