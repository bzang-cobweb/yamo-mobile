import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import {
  Nunito_400Regular,
  Nunito_500Medium,
  Nunito_600SemiBold,
  Nunito_700Bold,
  Nunito_800ExtraBold,
  Nunito_400Regular_Italic,
  Nunito_500Medium_Italic,
  Nunito_600SemiBold_Italic,
  Nunito_700Bold_Italic,
  Nunito_800ExtraBold_Italic,
  useFonts,
} from '@expo-google-fonts/nunito';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect, useState } from 'react';
import { Platform, useColorScheme, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAuth } from '@/features/auth/hooks/useAuth';
import { useCountry } from '@/features/country/context/CountryContext';
import { CountryProvider } from '@/features/country/providers/CountryProvider';
import { EntryScreen } from '@/features/country/screens/EntryScreen';
import { AuthSheetHost } from '@/features/auth/components/AuthSheet';
import { AuthProvider } from '@/features/auth/providers/AuthProvider';
import { ConnectivityGate } from '@/shared/components/ConnectivityGate';
import { ToastHost } from '@/shared/components/Toast';
import { ServedSheetHost } from '@/shared/navigation/ServedSheetHost';
import { bindQueriesToNetwork, recheckNetwork, useIsOnline } from '@/shared/network/connectivity';
import { Spacing } from '@/shared/theme/theme';

/**
 * Écran de départ de la pile racine pour un invité : l'accueil. Connecté, l'accueil
 * est protégé et la pile part du menu (`(tabs)`).
 */
export const unstable_settings = { anchor: '(tabs)' };

SplashScreen.preventAutoHideAsync();
bindQueriesToNetwork();

export default function RootLayout() {
  const colorScheme = useColorScheme();
  const [queryClient] = useState(() => new QueryClient());
  // La police de l'app, chargée avant le premier écran ; l'écran de démarrage reste affiché d'ici là (décision
  // 2026-11-25-police-nunito). Un échec de chargement n'empêche pas l'app de s'ouvrir, en police système.
  const [fontsLoaded, fontsError] = useFonts({
    Nunito_400Regular,
    Nunito_500Medium,
    Nunito_600SemiBold,
    Nunito_700Bold,
    Nunito_800ExtraBold,
    Nunito_400Regular_Italic,
    Nunito_500Medium_Italic,
    Nunito_600SemiBold_Italic,
    Nunito_700Bold_Italic,
    Nunito_800ExtraBold_Italic,
  });

  if (!fontsLoaded && !fontsError) {
    return null;
  }

  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <CountryProvider>
          <ThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
            <RootNavigator />
          </ThemeProvider>
        </CountryProvider>
      </AuthProvider>
    </QueryClientProvider>
  );
}

/**
 * Avant tout, l'écran d'entrée tant qu'aucun pays n'est choisi (décisions
 * 2026-11-18-espace-pays et 2026-11-18-ecran-entree-toujours). Puis les écrans
 * accessibles selon l'état de connexion. L'écran de démarrage (sans texte)
 * reste affiché pendant le chargement. L'écran courant ne s'affiche que si l'app
 * peut fonctionner : sans internet, à tout moment, ou si le démarrage a échoué,
 * l'écran hors ligne le recouvre (décision 2026-11-16-ecran-hors-ligne-permanent).
 */
/**
 * La présentation d'une page en modale (un formulaire du profil). iOS : `modal`, une feuille par-dessus la page, qui
 * reste visible en retrait. Android : `modal` y prend tout l'écran ; `formSheet` donne la même feuille, arrondie, qui
 * laisse en haut la bande des panneaux (`BottomSheet` : la barre d'état et `Spacing.four`) au-dessus de la page assombrie.
 */
function useModalOptions() {
  const { height } = useWindowDimensions();
  const insets = useSafeAreaInsets();

  if (Platform.OS !== 'android') {
    return { presentation: 'modal' as const };
  }
  // La hauteur de la feuille, en part de la fenêtre sous la barre d'état (`sheetShouldOverflowTopInset` faux).
  const below = height - insets.top;

  return { presentation: 'formSheet' as const, sheetAllowedDetents: [Math.min(1, (below - Spacing.four) / below)], sheetCornerRadius: 20, sheetGrabberVisible: false };
}

function RootNavigator() {
  const { isLoading: authLoading, offline: failedToStart, isRetrying, retry, user } = useAuth();
  const country = useCountry();
  const isLoading = authLoading || !country.ready;
  const offline = !useIsOnline() || failedToStart || country.failed;
  const modalOptions = useModalOptions();

  useEffect(() => {
    if (!isLoading || offline) {
      SplashScreen.hideAsync();
    }
  }, [isLoading, offline]);

  // « Réessayer » : d'abord l'état réel du réseau (le système ne signale pas toujours son retour), puis les chargements.
  const retryAll = () => {
    void recheckNetwork().finally(() => {
      retry();
      country.retry();
    });
  };

  return (
    <ConnectivityGate offline={offline} onRetry={retryAll} retrying={isRetrying}>
      {/* Pas encore entré dans un pays : l'écran d'entrée (décision 2026-11-18-ecran-entree-toujours). */}
      {!isLoading && country.country === null && <EntryScreen showLanguage={user === null} />}
      {!isLoading && country.country !== null && (
        <Stack screenOptions={{ headerShown: false }}>
          {/* Fiche d'une offre : pour un visiteur comme pour un membre (décision 2026-11-18-fiche-offre). */}
          <Stack.Screen name="offers/[id]/index" />
          {/* Tous les avis d'une offre, ouverts comme la fiche (décision 2026-11-19-nuit-tous-les-avis). */}
          <Stack.Screen name="offers/[id]/reviews" />
          {/* Les partenaires et la page de chacun (décision 2026-11-23-partenaires-liste-detail). */}
          <Stack.Screen name="partners/index" />
          <Stack.Screen name="partners/[id]" />
          {/* Les filtres d'une liste (décision 2026-11-19-contrat-filtres-vitrine). */}
          <Stack.Screen name="filters/[list]" />
          {/* Les onglets, pour un visiteur comme pour un membre ; un visiteur voit la connexion dans Notifications et Profil
              (décision 2026-11-27-visiteur-onglets). */}
          <Stack.Screen name="(tabs)" />
          <Stack.Protected guard={user !== null}>
            {/* Un formulaire du profil et son code de confirmation, dans une modale (décisions
                2026-11-19-contrat-bouton-fixe-formulaires, 2026-11-28-app-page-du-code, 2026-11-29-app-formulaire-en-modale). */}
            <Stack.Screen name="forms/(modal)" options={modalOptions} />
            {/* Un formulaire du profil en page : Notifications, Préférences (décision 2026-11-29-notifications-et-preferences-en-page). */}
            <Stack.Screen name="forms/page/[form]" />
            {/* Une page servie (décisions 2026-11-27-menu-profil-icones-sous-menus et web 2026-12-19-routes-forms-et-pages). */}
            <Stack.Screen name="pages/[page]" />
            {/* Les anciens chemins des liens déjà envoyés, redirigés vers les nouveaux. */}
            <Stack.Screen name="profile/[form]" />
            <Stack.Screen name="profile/menu/[menu]" />
            {/* Une liste servie, par-dessus les onglets, sans menu du bas (décisions 2026-11-19-contrat-reservations-logements-profil
                et 2026-12-04-chemin-lists) ; l'ancien chemin reste pour les liens déjà envoyés. */}
            <Stack.Screen name="lists/[list]" />
            <Stack.Screen name="profile/lists/[list]" />
            {/* Une liste de favoris ouverte (décision 2026-11-27-listes-de-favoris). */}
            <Stack.Screen name="wishlists/[id]" />
            {/* Son avis sur une offre, ouvert depuis la fiche (décision 2026-11-19-contrat-avis-offres). */}
            <Stack.Screen name="offers/[id]/review" />
            {/* Réserver ou demander une visite, depuis la fiche (décision 2026-11-19-contrat-reservations). */}
            <Stack.Screen name="offers/[id]/book" />
            {/* Le calendrier de son offre, depuis « Mes logements » (décision 2026-11-19-contrat-calendrier-offre). */}
            <Stack.Screen name="offers/[id]/calendar" />
            {/* La page publique d'un membre, depuis son nom dans une notification (décision 2026-11-19-page-membre). */}
            <Stack.Screen name="members/[id]/index" />
            {/* Tous les biens d'un membre, depuis la flèche du carrousel de sa page (décision 2026-12-07-afficher-mes-biens). */}
            <Stack.Screen name="members/[id]/offers" />
            {/* La page d'une conversation (chantier 2026-12-08-conversations). */}
            <Stack.Screen name="conversations/[uuid]" />
          </Stack.Protected>
        </Stack>
      )}
      {/* Se connecter ou s'inscrire, dans un panneau ouvert depuis n'importe quel écran (décision 2026-11-28-app-connexion-panneau). */}
      {!isLoading && country.country !== null && <AuthSheetHost />}
      {/* Les panneaux que le serveur sert `opens_in: sheet`, depuis un écran qui ne sait pas les ouvrir lui-même (contrat web
          2026-12-19-ouverture-servie-partout). */}
      {!isLoading && country.country !== null && <ServedSheetHost />}
      {/* Le bandeau des messages qui suivent une action, par-dessus tous les écrans (décision 2026-11-21-bandeau-messages). */}
      <ToastHost />
    </ConnectivityGate>
  );
}
