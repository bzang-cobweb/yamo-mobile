import { Image } from 'expo-image';
import { SymbolView } from 'expo-symbols';
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import { useI18n } from '@/shared/i18n/I18nContext';
import { ThemedText } from '@/shared/theme/components/themed-text';
import { useTheme } from '@/shared/theme/hooks/use-theme';
import { Spacing } from '@/shared/theme/theme';

import type { FieldOption } from '../../types';

type Props = {
  options: FieldOption[];
  values: string[];
  onChange: (values: string[]) => void;
  /** Sa recherche en tête (le libellé et la deuxième ligne de chaque option). */
  searchable?: boolean;
  /** À partir de ce nombre d'options seulement, la recherche (servi : `search_from`) ; moins, les options seules. */
  searchFrom?: number;
  /** Au plus ce nombre d'options cochées : atteint, les autres ne se cochent plus (les places libres d'un pack). */
  max?: number | null;
  /**
   * En lecture seule (servi : `readonly`) : les options s'affichent, sans coche ni toucher (« affiche les packs mais pas
   * possible de les sélectionner », décision web 2026-12-16-prendre-un-pack-depuis-une-offre).
   */
  readonly?: boolean;
  /** Préfixe des testID (`field-<nom>`). */
  testIDPrefix: string;
};

/**
 * Un choix multiple ouvert dans le formulaire (décision web 2026-12-15-selecteur-dans-le-panneau) : sa recherche, puis
 * ses options à cocher, une par ligne, comme dans la fenêtre du sélecteur — la photo devant, le nom, sa deuxième ligne
 * dessous (l'adresse d'une offre), la coche (✓) à droite. La valeur suit l'ordre des options.
 */
/**
 * À partir de combien d'options la recherche s'affiche, sans valeur servie (« la recherche ne s'affiche qu'à partir d'un
 * certain nombre d'options passé en paramètre par défaut 10 »).
 */
export const SEARCH_FROM = 10;

export function OptionsList({ options, values, onChange, searchable = false, searchFrom = SEARCH_FROM, max = null, readonly = false, testIDPrefix }: Props) {
  const { t } = useI18n();
  const theme = useTheme();
  const [query, setQuery] = useState('');
  const filtered = useMemo(() => {
    const needle = query.trim().toLocaleLowerCase();

    return needle === '' ? options : options.filter((option) => `${option.label} ${option.hint ?? ''}`.toLocaleLowerCase().includes(needle));
  }, [options, query]);

  // Un seul choix (« Choisir un pack ») : toucher une autre ligne remplace le choix, rien n'est grisé.
  const single = max === 1;
  const full = !single && max !== null && values.length >= max;

  function toggle(value: string) {
    if (single && !values.includes(value)) {
      onChange([value]);

      return;
    }
    if (full && !values.includes(value)) {
      return;
    }
    const next = values.includes(value) ? values.filter((chosen) => chosen !== value) : [...values, value];
    onChange(options.map((option) => option.value).filter((optionValue) => next.includes(optionValue)));
  }

  return (
    <View style={styles.body} testID={`${testIDPrefix}-list`}>
      {searchable && options.length >= searchFrom && (
        // Une loupe devant, comme la recherche des listes (décision 2026-11-27-select-loupe).
        <View style={[styles.searchField, { backgroundColor: theme.backgroundElement }]}>
          <SymbolView name={{ ios: 'magnifyingglass', android: 'search', web: 'search' }} size={18} tintColor={theme.textSecondary} />
          <TextInput
            testID={`${testIDPrefix}-search`}
            value={query}
            onChangeText={setQuery}
            placeholder={t('form.search')}
            placeholderTextColor={theme.textSecondary}
            autoCorrect={false}
            style={[styles.search, { color: theme.text }]}
          />
        </View>
      )}
      {filtered.map((option) => {
        const checked = values.includes(option.value);
        // Le maximum atteint : les autres, grisées, ne se cochent plus ; décocher reste possible.
        const locked = full && !checked;

        return (
          <Pressable
            key={option.value}
            testID={`${testIDPrefix}-option-${option.value}`}
            accessibilityRole={readonly ? undefined : 'checkbox'}
            accessibilityState={readonly ? undefined : { checked, disabled: locked }}
            disabled={locked || readonly}
            onPress={() => toggle(option.value)}
            // Cochée : un fond et une bordure violets, bien visibles (« la sélection n'est pas très visible »).
            style={({ pressed }) => [
              styles.option,
              // Chaque option bordée (« mettre les bordures aux options ») ; cochée, en violet.
              { borderColor: checked ? theme.primary : theme.backgroundSelected, backgroundColor: checked ? `${theme.primary}14` : 'transparent' },
              locked && styles.locked,
              pressed && styles.pressed,
            ]}>
            {option.image && <Image source={{ uri: option.image }} style={styles.image} contentFit="cover" accessibilityIgnoresInvertColors />}
            <View style={styles.label}>
              <ThemedText numberOfLines={2}>{option.label}</ThemedText>
              {option.hint && (
                // Sur deux lignes au besoin : la fin d'un pack reste lisible (« indiquer la date dans les options »).
                <ThemedText type="small" themeColor="textSecondary" numberOfLines={2} testID={`${testIDPrefix}-option-${option.value}-hint`}>
                  {option.hint}
                </ThemedText>
              )}
            </View>
            {/* Un rond (un seul choix) ou un carré (plusieurs), plein et violet une fois coché ; en lecture seule, aucun. */}
            {!readonly && (
              <View
                testID={`${testIDPrefix}-option-${option.value}-mark`}
                style={[
                  styles.mark,
                  single && styles.markRound,
                  { borderColor: checked ? theme.primary : theme.textSecondary, backgroundColor: checked ? theme.primary : 'transparent' },
                ]}>
                {checked && <SymbolView name={{ ios: 'checkmark', android: 'check', web: 'check' }} size={14} weight="bold" tintColor={theme.onPrimary} />}
              </View>
            )}
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  body: { gap: Spacing.two },
  // Comme la fenêtre du sélecteur (`OptionsModal`).
  searchField: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, borderRadius: 8, paddingHorizontal: Spacing.three, marginBottom: Spacing.two },
  search: { flex: 1, paddingVertical: Spacing.two, fontSize: 16 },
  option: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, paddingVertical: Spacing.three, paddingHorizontal: Spacing.three, borderWidth: 1.5, borderRadius: 12 },
  mark: { width: 22, height: 22, borderWidth: 2, borderRadius: 6, alignItems: 'center', justifyContent: 'center' },
  markRound: { borderRadius: 11 },
  image: { width: 40, height: 40, borderRadius: 8 },
  label: { flex: 1 },
  locked: { opacity: 0.4 },
  pressed: { opacity: 0.6 },
});
