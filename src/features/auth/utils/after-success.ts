import { router, type Href } from 'expo-router';
import { createContext, useContext } from 'react';
import { Alert } from 'react-native';

import type { FormValues } from '@/features/form/types';
import { showToast } from '@/shared/components/Toast';

import { AuthContext } from '../context/AuthContext';
import { profileFormService, type ProfileSubmission } from '../services/ProfileFormService';
import { verifyByCode } from './code-page';
import { forgetLastSignInOf } from './last-sign-in';
import { backToProfile, backWithNotice } from './profile-notice';

/**
 * Ce qui suit un envoi réussi, le même pour le bouton d'envoi d'un formulaire du profil, une action sous un formulaire
 * et une action d'une liste (décision 2026-11-28-actions-sous-formulaire) :
 * - `stay` : le message, l'app reste sur place ;
 * - `reload` : le message, puis le même formulaire rechargé (mêmes paramètres) ;
 * - `back` : retour à l'écran précédent, avec le message ;
 * - `profile` : retour au profil, avec le message ;
 * - `sign-out` : le message, puis la déconnexion ;
 * - `close` : le panneau qui montre la liste ou le formulaire se ferme, avec le message ; hors d'un panneau, le message
 *   seul (décision 2026-12-01-panneau-favoris-servi) ;
 * - `next` : le formulaire que désigne la réponse s'ouvre à la place de celui envoyé, dans le même panneau ou le même
 *   écran ; le message est sur lui (décision web 2026-12-17-etape-apres-envoi). Sans lien : comme `close`.
 * Une réponse défi passe d'abord par la page du code (`verifyByCode`) : rien ne suit si elle est fermée avant.
 */

export type Success = ProfileSubmission['success'];

/** Les suites qui dépendent de l'écran (routeur, panneau, session). */
export type SuccessHandlers = {
  back: (message: string) => void;
  profile: (message: string) => void;
  signOut: (message: string) => Promise<void> | void;
  /** Recharger le formulaire affiché ; absent : le message seul. */
  reload?: () => void;
  /** Fermer le panneau affiché, avec le message ; absent (hors d'un panneau) : le message seul. */
  close?: (message: string) => void;
  /** Ouvrir le formulaire `link` à la place de celui envoyé ; par défaut, l'écran remplacé. */
  next?: (link: string, message: string) => void;
};

/** Les suites qu'un écran (un panneau) remplace pour les formulaires qu'il affiche ; absentes : celles par défaut. */
export const SuccessHandlersContext = createContext<Partial<SuccessHandlers>>({});

/** Les suites de l'écran, sinon : retour avec le message, retour au profil, message puis déconnexion. */
export function useSuccessHandlers(): SuccessHandlers {
  const overrides = useContext(SuccessHandlersContext);
  const auth = useContext(AuthContext);

  return {
    back: backWithNotice,
    profile: backToProfile,
    next: (link) => router.replace(link as Href),
    signOut: async (message) => {
      Alert.alert(message);
      // `sign-out` suit la suppression du compte : l'appareil l'oublie (décision 2026-11-28-app-memoire-effacee).
      if (auth?.user) {
        await forgetLastSignInOf(auth.user);
      }
      await auth?.signOut();
    },
    ...overrides,
  };
}

/** Exécute la suite servie. */
export async function afterSuccess(success: Success, handlers: SuccessHandlers, next: string | null = null): Promise<void> {
  if (success.action === 'next') {
    if (next !== null && handlers.next) {
      handlers.next(next, success.message);

      return;
    }
    if (handlers.close) {
      handlers.close(success.message);
    } else {
      handlers.back(success.message);
    }

    return;
  }
  if (success.action === 'stay') {
    showToast(success.message);

    return;
  }
  if (success.action === 'reload') {
    showToast(success.message);
    handlers.reload?.();

    return;
  }
  if (success.action === 'close') {
    if (handlers.close) {
      handlers.close(success.message);
    } else {
      showToast(success.message);
    }

    return;
  }
  if (success.action === 'back') {
    handlers.back(success.message);

    return;
  }
  if (success.action === 'profile') {
    handlers.profile(success.message);

    return;
  }
  await handlers.signOut(success.message);
}

/**
 * Envoie `body` comme le décrit `submission`, puis : un défi → la page du code, et la suite une fois le code validé
 * (rien si la page est fermée avant) ; sinon la suite tout de suite. Une erreur de l'API remonte à l'appelant.
 */
export async function submitAndFollow(submission: ProfileSubmission, body: FormValues, handlers: SuccessHandlers): Promise<void> {
  const result = await profileFormService.submit(submission, body);

  if (result.kind === 'challenge' && (await verifyByCode(result.challenge)) === null) {
    return;
  }

  await afterSuccess(submission.success, handlers, result.kind === 'next' ? result.link : null);
}
