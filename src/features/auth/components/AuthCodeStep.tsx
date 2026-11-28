import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { FormLoader } from '@/features/form/components/FormLoader';
import { BottomSheet } from '@/shared/components/BottomSheet';
import { ThemedText } from '@/shared/theme/components/themed-text';
import { useTheme } from '@/shared/theme/hooks/use-theme';
import { Spacing } from '@/shared/theme/theme';

import { useAuth } from '../hooks/useAuth';
import { verificationService } from '../services/VerificationService';
import type { Challenge, LoginChannel, VerifyResult } from '../types';
import { deviceName } from '../utils/device-name';
import { ResendCodeLink } from './ResendCodeLink';

/** « Essayer autrement » : l'autre canal, et son identifiant masqué s'il est connu. */
export type OtherWay = { channel: LoginChannel; masked: string | null };

type Props = {
  challenge: Challenge;
  /** L'autre canal que celui du code envoyé. */
  otherWay: OtherWay;
  /** Le code validé : l'étape suivante (mot de passe, récupération du compte…). */
  onVerified: (result: VerifyResult) => Promise<void>;
  /** Recevoir un code par l'autre canal. */
  onOtherWay: (channel: LoginChannel) => Promise<void>;
};

/**
 * L'étape du code (contrat 2026-11-28-panneau-et-profil) : le formulaire générique `auth.code?challenge=` (titre et
 * sous-titre servis, « Nous avons envoyé un code à <masqué> » ; pas de bouton, envoyé dès le sixième chiffre), « Vous
 * ne l'avez pas reçu ? Envoyer un nouveau code », et le bouton « Essayer autrement » (un panneau à la hauteur de son
 * contenu : un code par SMS ou par e-mail). Le retour est la flèche de l'en-tête du panneau.
 */
export function AuthCodeStep({ challenge, otherWay, onVerified, onOtherWay }: Props) {
  const { t } = useAuth();
  const theme = useTheme();
  const [choosing, setChoosing] = useState(false);

  return (
    <View style={styles.step} testID="auth-code">
      <FormLoader
        // Un nouveau défi (autre canal) repart d'un champ vide.
        key={`${challenge.challenge}-${challenge.channel}`}
        name="auth.code"
        params={{ challenge: challenge.challenge }}
        onSubmit={async (values) => onVerified(await verificationService.verify(challenge, String(values.code ?? ''), deviceName()))}
      />
      <Pressable
        accessibilityRole="button"
        testID="auth-code-other-way"
        style={({ pressed }) => [styles.button, { borderColor: theme.primary }, pressed && styles.pressed]}
        onPress={() => setChoosing(true)}>
        <ThemedText type="smallBold" style={{ color: theme.primary }}>
          {t('auth.tryAnotherWay')}
        </ThemedText>
      </Pressable>
      <ResendCodeLink challenge={challenge} testID="auth-code-resend" />

      <BottomSheet visible={choosing} title={t('auth.tryAnotherWay')} fitContent onClose={() => setChoosing(false)} testID="auth-other-way">
        <View style={styles.choices}>
          <Pressable
            accessibilityRole="button"
            testID={`auth-other-way-${otherWay.channel}`}
            onPress={() => {
              setChoosing(false);
              void onOtherWay(otherWay.channel);
            }}>
            <ThemedText type="smallBold">{t(otherWay.channel === 'phone' ? 'auth.codeBySms' : 'auth.codeByEmail')}</ThemedText>
            {otherWay.masked !== null && (
              <ThemedText type="small" themeColor="textSecondary" testID="auth-other-way-masked">
                {otherWay.masked}
              </ThemedText>
            )}
          </Pressable>
        </View>
      </BottomSheet>
    </View>
  );
}

const styles = StyleSheet.create({
  step: { gap: Spacing.three },
  // Un bouton secondaire, sous le champ code : bordé de la couleur principale, comme le bouton d'une section.
  button: { alignSelf: 'stretch', alignItems: 'center', borderWidth: 1, borderRadius: 8, paddingVertical: Spacing.three },
  pressed: { opacity: 0.6 },
  choices: { padding: Spacing.four, gap: Spacing.three },
});
