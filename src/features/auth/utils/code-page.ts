import { router } from 'expo-router';

import type { Challenge, VerifyResult } from '../types';

/**
 * La page du code du profil (`/profile/code`, décision 2026-11-28-app-page-du-code) : un formulaire du profil, une
 * action de liste ou du menu du haut a reçu un défi ; l'opération n'est faite qu'une fois le code validé. Le défi
 * attendu est un état du module : l'appelant ouvre la page par {@link verifyByCode} et en attend le résultat, la page
 * (`CodeScreen`) le lit et le rend.
 */

/** Le dernier code validé : compte modifié, ou session. */
export type VerifiedResult = Exclude<VerifyResult, { kind: 'pending' }>;

export type CodeRequest = {
  challenge: Challenge;
  /** Le compte renvoyé est repris par la page (`setUser`) ; faux : l'appelant s'en charge (formulaire du profil). */
  applyUser: boolean;
  /** Le titre de la page : celui du formulaire qui l'a ouverte ; sans, « Code de confirmation » (décision 2026-11-29-titre-du-code). */
  title?: string;
  /**
   * Ouverte par un formulaire, dans sa modale : la flèche y revient, la croix ferme tout (décision
   * 2026-11-29-code-retour-et-alignement). Dit par l'appelant : l'état de la pile lu dans la page est figé.
   */
  afterForm: boolean;
  resolve: (result: VerifiedResult | null) => void;
};

let request: CodeRequest | null = null;
const listeners = new Set<() => void>();

function emit() {
  listeners.forEach((listener) => listener());
}

export function subscribeCodePage(listener: () => void) {
  listeners.add(listener);

  return () => {
    listeners.delete(listener);
  };
}

/** La demande en cours, `null` sans page du code ouverte. */
export function currentCodeRequest(): CodeRequest | null {
  return request;
}

/** Un code suivant est attendu (`pending`) : la même page le demande. */
export function nextChallenge(challenge: Challenge) {
  if (request === null) {
    return;
  }
  request = { ...request, challenge };
  emit();
}

/**
 * Fin de la demande : le résultat validé, ou `null` (la page quittée avant : croix, geste ou bouton retour). La page
 * revient à l'écran d'avant avant que l'appelant ne reprenne la main (message, rechargement, suite du formulaire).
 */
export function settleCodePage(result: VerifiedResult | null) {
  const current = request;
  request = null;
  emit();
  current?.resolve(result);
}

/**
 * Ouvre la page du code pour `challenge` ; la promesse rend le dernier résultat validé, ou `null` si la page est
 * quittée avant. Une nouvelle demande clôt la précédente (`null`).
 */
export function verifyByCode(
  challenge: Challenge,
  {
    applyUser = true,
    open = () => router.push('/profile/code'),
    title,
    afterForm = false,
  }: { applyUser?: boolean; open?: () => void; title?: string; afterForm?: boolean } = {},
): Promise<VerifiedResult | null> {
  if (request !== null) {
    settleCodePage(null);
  }

  const promise = new Promise<VerifiedResult | null>((resolve) => {
    request = { challenge, applyUser, title, afterForm, resolve };
  });
  emit();
  // `open` : un formulaire l'ouvre dans sa propre modale (décision 2026-11-29-code-retour-et-alignement).
  open();

  return promise;
}

/** La page du code est-elle ouverte ? (tests) */
export function isCodePageOpen(): boolean {
  return request !== null;
}
