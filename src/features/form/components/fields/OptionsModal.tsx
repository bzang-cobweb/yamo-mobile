import { Image } from 'expo-image';
import { SymbolView, type SymbolViewProps } from 'expo-symbols';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';

import { BottomSheet } from '@/shared/components/BottomSheet';
import { useI18n } from '@/shared/i18n/I18nContext';
import { ThemedText } from '@/shared/theme/components/themed-text';
import { useTheme } from '@/shared/theme/hooks/use-theme';
import { Spacing } from '@/shared/theme/theme';

import type { FieldOption } from '../../types';

/**
 * Au-delà de ce nombre d'options, la liste propose une recherche (ex. les ~245 pays) ; en deçà, pas de champ de
 * recherche (décision 2026-11-29-recherche-au-dela-de-dix).
 */
const SEARCH_FROM = 10;

type Props = {
  visible: boolean;
  title: string | null;
  options: FieldOption[];
  selected: string;
  onSelect: (value: string) => void;
  onClose: () => void;
  /** Préfixe des testID des options (`field-<nom>`). */
  testIDPrefix: string;
  /** Au-delà de ce nombre d'options, la recherche est proposée ; 10 par défaut. */
  searchFrom?: number;
  /** Au plus ce nombre d'options affichées ; la recherche trouve les autres. Sans : toutes. */
  limit?: number;
  /** Un champ facultatif : une première ligne (« Aucun ») retire la valeur (décision 2026-11-21-choix-facultatif-effacable). */
  clearable?: boolean;
  /** Une icône devant chaque option (l'épingle des régions, décision 2026-11-25-region-icone) ; sans : aucune. */
  icon?: SymbolViewProps['name'];
  /**
   * Choix multiple (les offres d'un pack, décision web 2026-12-14-selecteur-offres-ouvert) : les valeurs déjà choisies ;
   * toucher une option la coche ou la décoche, « Valider » rend les choix à `onConfirm`. Sans : un seul choix.
   */
  multiple?: string[];
  onConfirm?: (values: string[]) => void;
};

/**
 * Fenêtre de choix commune aux listes déroulantes, au pays d'un téléphone et au pays courant : un panneau qui monte du bas, à
 * la hauteur de son contenu, avec sa recherche ; une option peut avoir une image devant son libellé (décision
 * 2026-11-27-select-images).
 */
export function OptionsModal({ visible, title, options, selected, onSelect, onClose, testIDPrefix, searchFrom = SEARCH_FROM, limit, clearable = false, icon, multiple, onConfirm }: Props) {
  const { t } = useI18n();
  const theme = useTheme();
  const [query, setQuery] = useState('');
  // Choix multiple : les cases cochées, reprises des valeurs du champ à chaque ouverture.
  const [draft, setDraft] = useState<string[]>(multiple ?? []);
  // À l'ouverture seulement (pendant le rendu, pas dans un effet) : les cases cochées ensuite restent.
  const [wasVisible, setWasVisible] = useState(visible);
  if (visible !== wasVisible) {
    setWasVisible(visible);
    if (visible && multiple) {
      setDraft(multiple);
    }
  }
  const isChosen = (value: string): boolean => (multiple ? draft.includes(value) : value === selected);
  function choose(value: string) {
    if (multiple) {
      setDraft(draft.includes(value) ? draft.filter((chosen) => chosen !== value) : [...draft, value]);

      return;
    }
    onSelect(value);
    close();
  }
  // La hauteur du contenu à l'ouverture, toutes les options affichées : la recherche ne la réduit pas, le panneau ne
  // rapetisse pas à chaque lettre (décision 2026-11-27-select-hauteur-stable).
  const [height, setHeight] = useState<number | null>(null);
  const filtered = useMemo(() => {
    const needle = query.trim().toLocaleLowerCase();

    const found = needle === '' ? options : options.filter((option) => `${option.label} ${option.hint ?? ''}`.toLocaleLowerCase().includes(needle));

    return limit === undefined ? found : found.slice(0, limit);
  }, [options, query, limit]);

  function close() {
    setQuery('');
    setHeight(null);
    onClose();
  }

  return (
    // Un panneau qui monte du bas, à la hauteur de son contenu (décision 2026-11-27-select-images) ; une longue liste
    // défile, jusqu'à la taille maximale.
    <BottomSheet visible={visible} title={title ?? ''} fitContent onClose={close} testID={`${testIDPrefix}-options`}>
      <View
        style={[styles.body, height !== null && { minHeight: height }]}
        onLayout={(event) => {
          // Mesurée sans recherche ; ensuite, elle ne fait que grandir (la liste complète après une recherche vidée).
          const measured = event.nativeEvent.layout.height;
          if (query === '' && (height === null || measured > height)) {
            setHeight(measured);
          }
        }}
        testID={`${testIDPrefix}-options-body`}>
        {/* La recherche au-delà du seuil, ou de la limite servie (décision 2026-11-29-recherche-au-dela-de-dix). */}
        {(options.length > searchFrom || (limit !== undefined && options.length > limit)) && (
          // Une loupe devant, comme la recherche des listes (décision 2026-11-27-select-loupe).
          <View style={[styles.searchField, { backgroundColor: theme.backgroundElement }]}>
            <SymbolView
              testID={`${testIDPrefix}-search-icon`}
              name={{ ios: 'magnifyingglass', android: 'search', web: 'search' }}
              size={18}
              tintColor={theme.textSecondary}
            />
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
        <ScrollView style={styles.list} keyboardShouldPersistTaps="handled">
          {clearable && (
            <Pressable
              testID={`${testIDPrefix}-option-none`}
              accessibilityRole="menuitem"
              accessibilityState={{ selected: selected === '' }}
              onPress={() => {
                onSelect('');
                close();
              }}
              style={({ pressed }) => [styles.option, pressed && styles.pressed]}>
              <View style={styles.optionRow}>
                <ThemedText themeColor="textSecondary" style={styles.label}>
                  {t('form.none')}
                </ThemedText>
                {selected === '' && <ThemedText type="smallBold">✓</ThemedText>}
              </View>
            </Pressable>
          )}
          {filtered.map((option) => (
            <Pressable
              key={option.value}
              testID={`${testIDPrefix}-option-${option.value}`}
              accessibilityRole="menuitem"
              accessibilityState={{ selected: isChosen(option.value) }}
              onPress={() => choose(option.value)}
              style={({ pressed }) => [styles.option, pressed && styles.pressed]}>
              <View style={styles.optionRow}>
                {icon && (
                  <SymbolView
                    testID={`${testIDPrefix}-option-${option.value}-icon`}
                    name={icon}
                    tintColor={isChosen(option.value) ? theme.text : theme.textSecondary}
                    size={18}
                  />
                )}
                {/* Son image devant, comme le drapeau d'un pays (la photo d'un logement). */}
                {option.image && (
                  <Image
                    source={{ uri: option.image }}
                    style={styles.image}
                    contentFit="cover"
                    accessibilityIgnoresInvertColors
                    testID={`${testIDPrefix}-option-${option.value}-image`}
                  />
                )}
                {/* Avec une photo (une offre), sa deuxième ligne sous son nom (son adresse, décision web
                    2026-12-14-selecteur-offres-ouvert) ; sinon à droite (l'indicatif d'un pays). */}
                {option.image ? (
                  <View style={styles.label}>
                    <ThemedText numberOfLines={2}>{option.label}</ThemedText>
                    {option.hint && (
                      <ThemedText type="small" themeColor="textSecondary" numberOfLines={1} testID={`${testIDPrefix}-option-${option.value}-hint`}>
                        {option.hint}
                      </ThemedText>
                    )}
                  </View>
                ) : (
                  <>
                    <ThemedText style={styles.label}>{option.label}</ThemedText>
                    {option.hint && <ThemedText themeColor="textSecondary">{option.hint}</ThemedText>}
                  </>
                )}
                {isChosen(option.value) && <ThemedText type="smallBold">✓</ThemedText>}
              </View>
            </Pressable>
          ))}
        </ScrollView>
        {/* Choix multiple : « Valider » garde les cases cochées, dans l'ordre des options. */}
        {multiple && (
          <Pressable
            testID={`${testIDPrefix}-confirm`}
            accessibilityRole="button"
            onPress={() => {
              onConfirm?.(options.map((option) => option.value).filter((value) => draft.includes(value)));
              close();
            }}
            style={({ pressed }) => [styles.confirm, { backgroundColor: theme.primary }, pressed && styles.pressed]}>
            <ThemedText type="smallBold" style={{ color: theme.onPrimary }}>
              {t('form.confirm')}
            </ThemedText>
          </Pressable>
        )}
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  confirm: { alignItems: 'center', borderRadius: 8, paddingVertical: Spacing.three, marginTop: Spacing.two },
  body: { flexShrink: 1, padding: Spacing.four, paddingTop: Spacing.three, gap: Spacing.two },
  list: { flexShrink: 1 },
  searchField: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, borderRadius: 8, paddingHorizontal: Spacing.three },
  search: { flex: 1, paddingVertical: Spacing.two, fontSize: 16 },
  option: { paddingVertical: Spacing.three },
  optionRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  image: { width: 40, height: 40, borderRadius: 8 },
  label: { flex: 1 },
  pressed: { opacity: 0.6 },
});
