import { Pressable, StyleSheet, View } from 'react-native';

import { useI18n } from '@/shared/i18n/I18nContext';
import { ThemedText } from '@/shared/theme/components/themed-text';
import { Spacing } from '@/shared/theme/theme';

/** « Effacer » sous une date facultative déjà choisie : le même pour les deux champs date. */
export function ClearDate({ name, disabled, onPress }: { name: string; disabled?: boolean; onPress: () => void }) {
  const { t } = useI18n();

  return (
    <View style={styles.actions}>
      <Pressable testID={`field-${name}-clear`} accessibilityRole="button" disabled={disabled} onPress={onPress}>
        <ThemedText type="linkPrimary">{t('form.clearDate')}</ThemedText>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  actions: { flexDirection: 'row', justifyContent: 'flex-end', paddingTop: Spacing.one },
});
