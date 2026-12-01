import { Image, type ImageStyle } from 'expo-image';
import type { StyleProp } from 'react-native';

import { useColorScheme } from '@/shared/theme/hooks/use-color-scheme';

/** Nom de la marque, lu par les lecteurs d'écran à la place du logo. */
export const BRAND_NAME = 'Stay';

/**
 * Fichiers du logo, livrés avec l'app (copies de `web/public/images/logo`) :
 * `couleur` sur fond clair, `inverse` sur fond sombre.
 */
const SOURCES = {
  word: {
    light: require('../../../assets/images/logo/stay-mot-couleur.svg'),
    dark: require('../../../assets/images/logo/stay-mot-inverse.svg'),
  },
  symbol: {
    light: require('../../../assets/images/logo/stay-symbole-couleur.svg'),
    dark: require('../../../assets/images/logo/stay-symbole-inverse.svg'),
  },
} as const;

/** Proportions largeur / hauteur de chaque déclinaison. */
export const BRAND_RATIOS = { word: 165 / 69, symbol: 39 / 51.5 } as const;

type Props = {
  /** `word` : le mot « stay », son s coiffé d'un toit, la queue du y sous le nom ; `symbol` : le s à toit seul. */
  variant: keyof typeof SOURCES;
  /** Hauteur affichée ; la largeur suit les proportions du logo. */
  height: number;
  style?: StyleProp<ImageStyle>;
  testID?: string;
};

/**
 * Logo Stay, dans la version qui convient au thème clair ou sombre.
 */
export function BrandLogo({ variant, height, style, testID }: Props) {
  const scheme = useColorScheme() === 'dark' ? 'dark' : 'light';

  return (
    <Image
      testID={testID}
      accessibilityRole="image"
      accessibilityLabel={BRAND_NAME}
      source={SOURCES[variant][scheme]}
      style={[{ height, width: height * BRAND_RATIOS[variant] }, style]}
      contentFit="contain"
    />
  );
}
