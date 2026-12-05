import { StyleSheet, View } from 'react-native';

import { Avatar } from '@/features/auth/components/Avatar';
import { TONE_COLORS } from '@/shared/components/StatusTag';
import { ThemedText } from '@/shared/theme/components/themed-text';
import { useTheme } from '@/shared/theme/hooks/use-theme';
import { Spacing } from '@/shared/theme/theme';

import type { FormAvatar } from '../types';

const SIZE = 96;
const BORDER = 2;

/**
 * Une personne en tête d'un formulaire servi (le panneau d'un membre, décision 2026-12-05-membre-formulaire-servi) : sa
 * photo ronde, sinon ses initiales, bordée de vert si elle est en ligne, discrètement sinon (décision
 * 2026-11-27-membres-photo-en-ligne), puis son nom, et la ligne servie sous lui (« Membre depuis décembre 2026 », décision
 * 2026-12-05-avatar-sous-titre).
 */
export function FormAvatarHeader({ avatar }: { avatar: FormAvatar }) {
  const theme = useTheme();
  const outer = SIZE + BORDER * 2;

  return (
    <View style={styles.header} testID="form-avatar">
      <View
        style={[styles.ring, { width: outer, height: outer, borderRadius: outer / 2, borderColor: avatar.online ? TONE_COLORS.success : theme.backgroundSelected }]}
        testID="form-avatar-photo">
        <Avatar user={{ initials: avatar.initials, avatar_url: avatar.photo }} size={SIZE} />
      </View>
      <ThemedText type="subtitle" style={styles.name} testID="form-avatar-name">
        {avatar.name}
      </ThemedText>
      {avatar.subtitle ? (
        <ThemedText themeColor="textSecondary" style={styles.name} testID="form-avatar-subtitle">
          {avatar.subtitle}
        </ThemedText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  header: { alignItems: 'center', gap: Spacing.two },
  ring: { borderWidth: BORDER, alignItems: 'center', justifyContent: 'center' },
  name: { textAlign: 'center' },
});
