import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocales } from 'expo-localization';
import { useCallback, useEffect, useMemo, useState, type PropsWithChildren } from 'react';

import { apiClient } from '@/shared/api/ApiClient';
import { ApiError, NetworkError } from '@/shared/api/errors';
import { I18nContext } from '@/shared/i18n/I18nContext';
import { pickBestLocale, translate } from '@/shared/i18n/locale';
import { readChosenLocale, saveChosenLocale } from '@/shared/i18n/locale-storage';
import { APP_LOCALES, DEFAULT_LOCALE } from '@/shared/i18n/messages';
import { localeService } from '@/shared/services/LocaleService';
import { messageService } from '@/shared/services/MessageService';
import { applyAppearance } from '@/shared/theme/appearance';

import { AuthContext } from '../context/AuthContext';
import { logoutService } from '../services/LogoutService';
import { profileService } from '../services/ProfileService';
import type { AuthContextValue, Session, User } from '../types';
import { forgetLastSignInIfChanged } from '../utils/last-sign-in';
import { clearToken, readToken, saveToken } from '../utils/token-storage';

const ME_KEY = ['auth', 'me'] as const;

/** Sans réseau, on n'insiste pas : l'écran hors ligne s'affiche tout de suite. */
function retryUnlessOffline(failureCount: number, error: Error): boolean {
  return !(error instanceof NetworkError) && failureCount < 1;
}

/**
 * Chargement de démarrage impossible : pas de réseau, ou serveur qui ne répond pas
 * comme l'API (arrêté derrière un proxy, erreur 5xx…). Sans ces données, l'app n'a
 * pas ses textes : seul l'écran hors ligne local peut s'afficher. Un jeton refusé
 * n'en est pas un : l'app revient à la connexion.
 */
function failedToLoad(query: { data: unknown; error: Error | null }): boolean {
  return query.data === undefined && query.error !== null && !(query.error instanceof ApiError && query.error.rejectsToken);
}

/**
 * Session de l'app : jeton (stockage chiffré), utilisateur connecté, langue —
 * celle du compte, sinon celle choisie sur l'écran d'accueil, sinon la meilleure
 * langue de l'appareil, parmi celles que l'API propose — et textes de l'interface servis par l'API dans cette langue.
 * Démarrage impossible (pas de réseau, serveur injoignable) : `offline`, l'app
 * affiche l'écran hors ligne local.
 */
export function AuthProvider({ children }: PropsWithChildren) {
  const queryClient = useQueryClient();
  // undefined : pas encore lu ; null : aucun jeton.
  const [token, setToken] = useState<string | null | undefined>(undefined);

  const applyToken = useCallback((value: string | null) => {
    apiClient.setToken(value);
    setToken(value);
  }, []);

  useEffect(() => {
    readToken().then(applyToken, () => applyToken(null));
  }, [applyToken]);

  // Langue choisie sur l'écran d'accueil. undefined : pas encore lue ; null : aucune.
  const [chosenLocale, setChosenLocale] = useState<string | null | undefined>(undefined);

  useEffect(() => {
    readChosenLocale().then(setChosenLocale, () => setChosenLocale(null));
  }, []);

  const chooseLocale = useCallback((code: string) => {
    setChosenLocale(code);
    saveChosenLocale(code).catch(() => undefined);
  }, []);

  // Langues proposées par l'API ; injoignable → les langues de l'app.
  const localesQuery = useQuery({
    queryKey: ['locales'],
    queryFn: () => localeService.list(),
    staleTime: Infinity,
    retry: retryUnlessOffline,
  });
  const available = localesQuery.data?.data.map((locale) => locale.code) ?? [...APP_LOCALES];
  const deviceLocales = useLocales().map((locale) => locale.languageTag);
  const preferred = chosenLocale ? [chosenLocale, ...deviceLocales] : deviceLocales;
  const guestLocale = pickBestLocale(preferred, available, localesQuery.data?.default ?? DEFAULT_LOCALE);

  const meQuery = useQuery({
    queryKey: [...ME_KEY, token],
    queryFn: () => profileService.get(),
    enabled: typeof token === 'string',
    retry: (failureCount, error) =>
      !(error instanceof ApiError && error.rejectsToken) && !(error instanceof NetworkError) && failureCount < 2,
  });

  // Jeton révoqué, expiré ou refusé : on l'oublie, l'app revient à la connexion.
  useEffect(() => {
    if (meQuery.error instanceof ApiError && meQuery.error.rejectsToken) {
      clearToken().finally(() => applyToken(null));
    }
  }, [applyToken, meQuery.error]);

  // N'importe quelle requête refusée faute de session (401 : jeton révoqué, compte suspendu) relit le compte, qui
  // confirme et ramène à la connexion sans attendre une relance de l'app (contrat
  // 2026-12-20-suspension-et-suite-des-signalements). Un 403 (refus d'une règle sur une ressource) ne déconnecte pas.
  useEffect(() => {
    if (typeof token !== 'string') {
      return;
    }
    const recheck = (error: unknown) => {
      if (error instanceof ApiError && error.status === 401) {
        void queryClient.invalidateQueries({ queryKey: [...ME_KEY, token] });
      }
    };
    const unsubscribeQueries = queryClient.getQueryCache().subscribe((event) => {
      if (event.type === 'updated' && event.action.type === 'error' && event.query.queryKey[0] !== ME_KEY[0]) {
        recheck(event.action.error);
      }
    });
    const unsubscribeMutations = queryClient.getMutationCache().subscribe((event) => {
      if (event.type === 'updated' && event.action.type === 'error') {
        recheck(event.action.error);
      }
    });

    return () => {
      unsubscribeQueries();
      unsubscribeMutations();
    };
  }, [queryClient, token]);

  const user = typeof token === 'string' ? (meQuery.data ?? null) : null;

  // L'apparence du compte, sinon (déconnecté) celle du téléphone (décision 2026-11-30-preference-apparence).
  useEffect(() => {
    applyAppearance(user?.appearance);
  }, [user?.appearance]);

  // Le compte a changé (profil enregistré, compte relu) : une information gardée par la mémoire de l'appareil qui
  // n'est plus la même l'efface (décision 2026-11-28-app-memoire-effacee).
  useEffect(() => {
    if (user !== null) {
      void forgetLastSignInIfChanged(user);
    }
  }, [user]);
  const locale = user?.locale ?? guestLocale;

  // Langue des requêtes : messages et formulaires de l'API dans la langue de l'app.
  apiClient.setLocale(locale);

  // Textes de l'interface, une fois la langue connue. Pendant un changement de
  // langue, les textes précédents restent affichés : la navigation n'est pas démontée.
  const localeKnown = token !== undefined && chosenLocale !== undefined && !localesQuery.isPending && !(typeof token === 'string' && meQuery.isPending);
  const messagesQuery = useQuery({
    queryKey: ['messages', locale],
    queryFn: () => messageService.get(),
    enabled: localeKnown,
    staleTime: Infinity,
    placeholderData: keepPreviousData,
    retry: retryUnlessOffline,
  });
  const messages = messagesQuery.data?.messages;

  const offline = failedToLoad(localesQuery) || (typeof token === 'string' && failedToLoad(meQuery)) || failedToLoad(messagesQuery);
  const isRetrying = localesQuery.isFetching || meQuery.isFetching || messagesQuery.isFetching;

  const retry = useCallback(() => {
    localesQuery.refetch();
    if (typeof token === 'string') {
      meQuery.refetch();
    }
    messagesQuery.refetch();
  }, [localesQuery, meQuery, messagesQuery, token]);

  const signIn = useCallback(
    async ({ user: signedIn, token: newToken }: Session) => {
      await saveToken(newToken);
      queryClient.setQueryData([...ME_KEY, newToken], signedIn);
      applyToken(newToken);
    },
    [applyToken, queryClient],
  );

  const signOut = useCallback(async () => {
    if (typeof token === 'string') {
      // La révocation côté serveur est souhaitée, pas nécessaire : le jeton local est oublié quoi qu'il arrive.
      await logoutService.logout().catch(() => undefined);
    }
    await clearToken();
    queryClient.removeQueries({ queryKey: ME_KEY });
    applyToken(null);
  }, [applyToken, queryClient, token]);

  const setUser = useCallback(
    (updated: User) => queryClient.setQueryData([...ME_KEY, token], updated),
    [queryClient, token],
  );

  const value = useMemo<AuthContextValue>(
    () => ({
      isLoading: !localeKnown || messagesQuery.isPending,
      offline,
      isRetrying,
      retry,
      user,
      locale,
      t: (key, params) => translate(messages ?? {}, locale, key, params),
      signIn,
      signOut,
      setUser,
    }),
    [isRetrying, locale, localeKnown, messages, messagesQuery.isPending, offline, retry, setUser, signIn, signOut, user],
  );

  const localeChosen = user !== null || typeof chosenLocale === 'string';

  // Connecté : changer de langue change celle du compte (décision
  // 2026-11-18-accueil-offres-du-pays) ; invité : celle gardée sur l'appareil.
  const chooseAppLocale = useCallback(
    (code: string) => {
      if (user === null) {
        chooseLocale(code);

        return;
      }

      if (code !== user.locale) {
        profileService.updateLocale(code).then(setUser, () => undefined);
      }
    },
    [chooseLocale, setUser, user],
  );

  const i18n = useMemo(
    () => ({ locale: value.locale, t: value.t, chooseLocale: chooseAppLocale, localeChosen }),
    [value.locale, value.t, chooseAppLocale, localeChosen],
  );

  return (
    <AuthContext.Provider value={value}>
      <I18nContext.Provider value={i18n}>{children}</I18nContext.Provider>
    </AuthContext.Provider>
  );
}
