import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import {
  Nunito_400Regular,
  Nunito_500Medium,
  Nunito_600SemiBold,
  Nunito_700Bold,
  Nunito_800ExtraBold,
  useFonts,
} from '@expo-google-fonts/nunito';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect, useState } from 'react';
import { useColorScheme } from 'react-native';

import { useAuth } from '@/features/auth/hooks/useAuth';
import { useCountry } from '@/features/country/context/CountryContext';
import { CountryProvider } from '@/features/country/providers/CountryProvider';
import { EntryScreen } from '@/features/country/screens/EntryScreen';
import { AuthSheetHost } from '@/features/auth/components/AuthSheet';
import { AuthProvider } from '@/features/auth/providers/AuthProvider';
import { ConnectivityGate } from '@/shared/components/ConnectivityGate';
import { ToastHost } from '@/shared/components/Toast';
import { bindQueriesToNetwork, useIsOnline } from '@/shared/network/connectivity';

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
  const [fontsLoaded, fontsError] = useFonts({ Nunito_400Regular, Nunito_500Medium, Nunito_600SemiBold, Nunito_700Bold, Nunito_800ExtraBold });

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
function RootNavigator() {
  const { isLoading: authLoading, offline: failedToStart, isRetrying, retry, user } = useAuth();
  const country = useCountry();
  const isLoading = authLoading || !country.ready;
  const offline = !useIsOnline() || failedToStart || country.failed;

  useEffect(() => {
    if (!isLoading || offline) {
      SplashScreen.hideAsync();
    }
  }, [isLoading, offline]);

  const retryAll = () => {
    retry();
    country.retry();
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
            <Stack.Screen name="profile/(modal)" options={{ presentation: 'modal' }} />
            {/* Un formulaire du profil en page : Notifications, Préférences (décision 2026-11-29-notifications-et-preferences-en-page). */}
            <Stack.Screen name="profile/page/[form]" />
            {/* Un sous-menu du profil (décision 2026-11-27-menu-profil-icones-sous-menus). */}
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
            {/* La page d'une notification, depuis l'onglet « Notifications ». */}
            <Stack.Screen name="notifications/[id]" />
            {/* La page d'une conversation (chantier 2026-12-08-conversations). */}
            <Stack.Screen name="conversations/[uuid]" />
            {/* Les notifications déjà filtrées, depuis une carte de « Mes logements », avec un retour (décision 2026-11-21-notifications-avec-retour). */}
            <Stack.Screen name="notifications/filtered" />
          </Stack.Protected>
        </Stack>
      )}
      {/* Se connecter ou s'inscrire, dans un panneau ouvert depuis n'importe quel écran (décision 2026-11-28-app-connexion-panneau). */}
      {!isLoading && country.country !== null && <AuthSheetHost />}
      {/* Le bandeau des messages qui suivent une action, par-dessus tous les écrans (décision 2026-11-21-bandeau-messages). */}
      <ToastHost />
    </ConnectivityGate>
  );
}
