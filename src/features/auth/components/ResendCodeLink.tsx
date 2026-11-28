import { Pressable, StyleSheet, View } from 'react-native';

import { useI18n } from '@/shared/i18n/I18nContext';
import { ThemedText } from '@/shared/theme/components/themed-text';
import { Spacing } from '@/shared/theme/theme';

import type { Challenge } from '../types';
import { resendCode } from '../utils/resend-code';

type Props = {
  challenge: Challenge;
  /** L'identifiant du lien (`auth-code-resend` dans le panneau, `code-resend` dans le profil). */
  testID?: string;
};

/**
 * « Vous ne l'avez pas reçu ? Envoyer un nouveau code » : le même texte et le même lien à la connexion et dans le
 * profil (contrat 2026-11-28-panneau-et-profil). Le message du renvoi dans le bandeau flottant (décision
 * 2026-11-21-bandeau-messages).
 */
export function ResendCodeLink({ challenge, testID = 'code-resend' }: Props) {
  const { t } = useI18n();

  return (
    <View style={styles.line}>
      <ThemedText themeColor="textSecondary">{t('auth.didntGetIt')}</ThemedText>
      <Pressable accessibilityRole="button" testID={testID} onPress={() => void resendCode(challenge, t)}>
        <ThemedText type="linkPrimary">{t('auth.sendNewCode')}</ThemedText>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  line: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center', gap: Spacing.one },
});
