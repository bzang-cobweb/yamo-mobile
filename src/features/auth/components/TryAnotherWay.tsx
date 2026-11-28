import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { BottomSheet } from '@/shared/components/BottomSheet';
import { ThemedText } from '@/shared/theme/components/themed-text';
import { useTheme } from '@/shared/theme/hooks/use-theme';
import { Spacing } from '@/shared/theme/theme';

import { useAuth } from '../hooks/useAuth';
import type { LoginChannel } from '../types';

type Props = {
  /** L'autre canal que celui du code envoyé. */
  channel: LoginChannel;
  /** Son identifiant masqué, s'il est connu. */
  masked: string | null;
  /** Recevoir un code par l'autre canal. */
  onChoose: (channel: LoginChannel) => Promise<void>;
};

/**
 * « Essayez autrement », sous le formulaire du code de la connexion (décision 2026-11-28-app-code-connexion) : un
 * bouton secondaire qui ouvre un panneau à la hauteur de son contenu, un code par SMS ou par e-mail.
 */
export function TryAnotherWay({ channel, masked, onChoose }: Props) {
  const { t } = useAuth();
  const theme = useTheme();
  const [choosing, setChoosing] = useState(false);

  return (
    <>
      <Pressable
        accessibilityRole="button"
        testID="auth-code-other-way"
        style={({ pressed }) => [styles.button, { borderColor: theme.primary }, pressed && styles.pressed]}
        onPress={() => setChoosing(true)}>
        <ThemedText type="smallBold" style={{ color: theme.primary }}>
          {t('auth.tryAnotherWay')}
        </ThemedText>
      </Pressable>

      <BottomSheet visible={choosing} title={t('auth.tryAnotherWay')} fitContent onClose={() => setChoosing(false)} testID="auth-other-way">
        <View style={styles.choices}>
          <Pressable
            accessibilityRole="button"
            testID={`auth-other-way-${channel}`}
            onPress={() => {
              setChoosing(false);
              void onChoose(channel);
            }}>
            <ThemedText type="smallBold">{t(channel === 'phone' ? 'auth.codeBySms' : 'auth.codeByEmail')}</ThemedText>
            {masked !== null && (
              <ThemedText type="small" themeColor="textSecondary" testID="auth-other-way-masked">
                {masked}
              </ThemedText>
            )}
          </Pressable>
        </View>
      </BottomSheet>
    </>
  );
}

const styles = StyleSheet.create({
  // Un bouton secondaire : bordé de la couleur principale, comme le bouton d'une section.
  button: { alignSelf: 'stretch', alignItems: 'center', borderWidth: 1, borderRadius: 8, paddingVertical: Spacing.three },
  pressed: { opacity: 0.6 },
  choices: { padding: Spacing.four, gap: Spacing.three },
});
