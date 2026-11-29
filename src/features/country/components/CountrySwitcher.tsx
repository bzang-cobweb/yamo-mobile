import { SymbolView } from 'expo-symbols';
import { useState } from 'react';
import { Pressable, StyleSheet } from 'react-native';

import { OptionsModal } from '@/features/form/components/fields/OptionsModal';
import { useI18n } from '@/shared/i18n/I18nContext';
import { ThemedText } from '@/shared/theme/components/themed-text';
import { useTheme } from '@/shared/theme/hooks/use-theme';

import { useCountry } from '../context/CountryContext';

/**
 * Drapeau du pays courant, dans la barre du haut (décision
 * 2026-11-18-accueil-offres-du-pays) : il ouvre directement la liste des pays,
 * avec recherche ; en choisir un autre change d'espace. Même avec un seul pays
 * ouvert, le sélecteur reste (décision 2026-11-19-selecteur-pays-toujours).
 */
export function CountrySwitcher() {
  const { t } = useI18n();
  const theme = useTheme();
  const { country, countries, enter } = useCountry();
  const [open, setOpen] = useState(false);

  if (!country) {
    return null;
  }

  return (
    <>
      <Pressable
        testID="country-switcher"
        accessibilityRole="button"
        accessibilityLabel={`${t('entry.changeCountry')} (${country.name})`}
        hitSlop={8}
        onPress={() => setOpen(true)}
        style={({ pressed }) => [styles.trigger, pressed && styles.pressed]}>
        <ThemedText style={styles.flag}>{country.flag}</ThemedText>
        <SymbolView name={{ ios: 'chevron.down', android: 'expand_more', web: 'expand_more' }} size={12} tintColor={theme.textSecondary} />
      </Pressable>
      <OptionsModal
        visible={open}
        title={t('entry.country')}
        options={countries.map((option) => ({ value: option.code, label: `${option.flag}  ${option.name}` }))}
        selected={country.code}
        onSelect={enter}
        onClose={() => setOpen(false)}
        // La recherche seulement au-delà de dix pays (décision 2026-11-29-recherche-au-dela-de-dix).
        testIDPrefix="country-switcher"
      />
    </>
  );
}

const styles = StyleSheet.create({
  trigger: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  flag: { fontSize: 22, lineHeight: 28 },
  pressed: { opacity: 0.6 },
});
