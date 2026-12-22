import { Image } from 'expo-image';
import { SymbolView } from 'expo-symbols';
import { StyleSheet, View } from 'react-native';

import { Avatar } from '@/features/auth/components/Avatar';
import { TONE_COLORS } from '@/shared/components/StatusTag';
import { ThemedText } from '@/shared/theme/components/themed-text';
import { useTheme } from '@/shared/theme/hooks/use-theme';
import { Spacing } from '@/shared/theme/theme';

import type { FormAvatar } from '../types';

const SIZE = 96;

/** Le nom sous la photo, au style du titre des pages et des formulaires : 18 en gras (demande de l'humain du 2026-12-10) ;
 *  le même dans le profil d'un membre (décision web 2026-12-14-profil-nom-style). */
export const AVATAR_NAME_STYLE = { fontSize: 18, lineHeight: 24, fontWeight: '700' } as const;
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
      {avatar.shape === 'square' ? (
        // Un logo, entier, dans un carré aux coins arrondis ; sans logo, l'icône d'image vide, comme les cartes de
        // partenaires (décision web 2026-12-13-invitation-recue-formulaire).
        <View style={[styles.square, { borderColor: theme.backgroundSelected }]} testID="form-avatar-photo">
          {avatar.photo ? (
            <Image source={{ uri: avatar.photo }} style={StyleSheet.absoluteFill} contentFit="contain" />
          ) : (
            <SymbolView name={{ ios: 'photo', android: 'image', web: 'image' }} size={36} tintColor={theme.textSecondary} />
          )}
        </View>
      ) : avatar.shape === 'rounded' ? (
        // Une photo en rectangle aux coins arrondis, comme les cartes (décision 2026-12-10-avis-photo-et-regle).
        <View style={[styles.rounded, { backgroundColor: theme.backgroundSelected }]} testID="form-avatar-photo">
          {avatar.photo ? <Image source={{ uri: avatar.photo }} style={StyleSheet.absoluteFill} contentFit="cover" /> : null}
        </View>
      ) : (
        <View
          style={[styles.ring, { width: outer, height: outer, borderRadius: outer / 2, borderColor: avatar.online ? TONE_COLORS.success : theme.backgroundSelected }]}
          testID="form-avatar-photo">
          <Avatar user={{ initials: avatar.initials, avatar_url: avatar.photo }} size={SIZE} />
        </View>
      )}
      {/* Le nom et sa ligne, proches l'un de l'autre : ils vont ensemble (demande de l'humain du 2026-12-22). Sans nom (la
          photo d'une offre, le titre étant celui du formulaire, décision 2026-12-10-avis-photo-et-regle) : rien. */}
      {avatar.name || avatar.subtitle ? (
        <View style={styles.identity} testID="form-avatar-identity">
          {avatar.name ? (
            // Au style du titre des pages et des formulaires, 18 en gras (demande de l'humain du 2026-12-10).
            <ThemedText style={[styles.title, styles.name]} testID="form-avatar-name">
              {avatar.name}
            </ThemedText>
          ) : null}
          {avatar.subtitle ? (
            <ThemedText themeColor="textSecondary" style={styles.name} testID="form-avatar-subtitle">
              {avatar.subtitle}
            </ThemedText>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  header: { alignItems: 'center', gap: Spacing.two },
  identity: { alignItems: 'center' },
  ring: { borderWidth: BORDER, alignItems: 'center', justifyContent: 'center' },
  rounded: { width: 160, height: 107, borderRadius: 8, overflow: 'hidden' },
  square: { width: SIZE, height: SIZE, borderRadius: 12, borderWidth: 1, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  name: { textAlign: 'center' },
  title: AVATAR_NAME_STYLE,
});
