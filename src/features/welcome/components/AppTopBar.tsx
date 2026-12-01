import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { CountrySwitcher } from '@/features/country/components/CountrySwitcher';
import { BrandLogo } from '@/shared/brand/BrandLogo';
import { ThemedText } from '@/shared/theme/components/themed-text';
import { ThemedView } from '@/shared/theme/components/themed-view';
import { Spacing } from '@/shared/theme/theme';


const BAR_HEIGHT = 52;
// Avec la queue du y, 28 de haut gardent les lettres à la taille de l'ancien mot à 24.
const LOGO_HEIGHT = 28;

/**
 * Barre fixe du haut (décision 2026-11-18-accueil-offres-du-pays) : le mot « stay » à gauche, livré avec l'app
 * (décision 2026-11-17-logo-livre-avec-le-code) ; à droite, le drapeau du pays,
 * qui ouvre sa liste. La langue est en bas de l'accueil d'un visiteur ; connecté,
 * elle se règle dans les préférences du compte (décision 2026-11-19-titre-tirets-avis).
 *
 * Avec `title`, le titre de la page à gauche, sans logo ni pays : les onglets où le pays ne change rien à ce qu'on
 * voit (« Mon espace », Notifications, Profil, décision 2026-12-01-barre-du-haut-par-onglet).
 */
export function AppTopBar({ title }: { title?: string }) {
  return (
    <ThemedView testID="app-top-bar">
      <SafeAreaView edges={['top', 'left', 'right']}>
        <View style={styles.bar}>
          {title === undefined ? (
            <>
              <BrandLogo variant="word" height={LOGO_HEIGHT} testID="app-top-bar-logo" />
              <CountrySwitcher />
            </>
          ) : (
            <ThemedText type="smallBold" numberOfLines={1} accessibilityRole="header" testID="app-top-bar-title">
              {title}
            </ThemedText>
          )}
        </View>
      </SafeAreaView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  bar: {
    height: BAR_HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.four,
  },
});
