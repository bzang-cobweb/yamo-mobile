import Constants from 'expo-constants';
import { Image, type ImageStyle } from 'expo-image';
import type { StyleProp } from 'react-native';

import { useApplication } from '@/features/welcome/hooks/useApplication';
import { useColorScheme } from '@/shared/theme/hooks/use-color-scheme';

/** Nom de l'app installée (`app.json`), tant que le nom servi n'est pas connu (chargement, hors ligne). */
const INSTALLED_NAME = Constants.expoConfig?.name ?? '';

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
 * Logo de l'application, dans la version qui convient au thème clair ou sombre. Les lecteurs d'écran lisent le nom
 * servi par l'API (`GET /api/v1/app`, `APP_NAME` du serveur).
 */
export function BrandLogo({ variant, height, style, testID }: Props) {
  const scheme = useColorScheme() === 'dark' ? 'dark' : 'light';
  const name = useApplication().data?.name || INSTALLED_NAME;

  return (
    <Image
      testID={testID}
      accessibilityRole="image"
      accessibilityLabel={name}
      source={SOURCES[variant][scheme]}
      style={[{ height, width: height * BRAND_RATIOS[variant] }, style]}
      contentFit="contain"
    />
  );
}
