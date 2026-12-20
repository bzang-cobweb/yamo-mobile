import { Image } from 'expo-image';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/shared/theme/components/themed-text';
import { useTheme } from '@/shared/theme/hooks/use-theme';
import { Spacing } from '@/shared/theme/theme';

import type { Partner } from '../types';

/**
 * Le logo d'un partenaire dans son cadre ; sans logo, son nom au centre du cadre, sans fond (décision
 * 2026-11-23-partenaires-logos). Le même sur l'accueil, la liste et la fiche. `framed={false}` : sans bordure ni
 * marge, le logo prend toute la place du cadre (la page « Partenaires », décision 2026-11-24-partenaires-logos-sans-cadre).
 * `named={false}` : sans logo, l'emplacement reste vide, sans le nom (les cartes de « Partenaires », décision
 * 2026-11-24-partenaires-cartes-sans-logo-vides). `outlinedWhenEmpty` : sans cadre, une bordure quand il n'a pas de logo
 * (le carrousel de l'accueil, « partenaires carousel mettre bordure si pas de logo », décision web
 * 2026-12-20-carrousel-partenaire-sans-logo-bordure).
 */
export function PartnerLogo({
  partner,
  size,
  framed = true,
  named = true,
  outlinedWhenEmpty = false,
  testID,
}: {
  partner: Pick<Partner, 'name' | 'logo'>;
  size: number;
  framed?: boolean;
  named?: boolean;
  outlinedWhenEmpty?: boolean;
  testID?: string;
}) {
  const theme = useTheme();
  const outer = size + 2 * Spacing.two;
  const inner = framed ? size : outer;
  const outlined = !framed && outlinedWhenEmpty && !partner.logo;

  return (
    <View
      style={[styles.box, framed && styles.frame, outlined && styles.outline, { width: outer, height: outer }, (framed || outlined) && { borderColor: theme.backgroundSelected }]}
      testID={testID ? `${testID}-box` : undefined}>
      {partner.logo ? (
        <Image source={{ uri: partner.logo }} style={{ width: inner, height: inner }} contentFit="contain" accessible={false} testID={testID ? `${testID}-logo` : undefined} />
      ) : named ? (
        <ThemedText type="smallBold" style={styles.name} numberOfLines={3}>
          {partner.name}
        </ThemedText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  // Les coins arrondis, avec ou sans cadre (décision 2026-11-24-partenaires-logos-sans-cadre) ; l'image est coupée aux coins.
  box: { alignItems: 'center', justifyContent: 'center', borderRadius: 8, overflow: 'hidden' },
  frame: { borderWidth: 1, padding: Spacing.two },
  outline: { borderWidth: 1 },
  name: { fontSize: 11, lineHeight: 15, textAlign: 'center' },
});
