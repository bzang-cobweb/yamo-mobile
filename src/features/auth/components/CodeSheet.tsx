import { useSyncExternalStore } from 'react';
import { StyleSheet, View } from 'react-native';

import { BottomSheet } from '@/shared/components/BottomSheet';
import { ToastHost } from '@/shared/components/Toast';
import { Spacing } from '@/shared/theme/theme';

import { useAuth } from '../hooks/useAuth';
import { verificationService } from '../services/VerificationService';
import type { Challenge } from '../types';
import { deviceName } from '../utils/device-name';
import { CodeStep } from './ChallengeFlow';

/**
 * Le code demandé par une action de liste ou d'en-tête (« Vérifier », « Supprimer » un numéro : contrat
 * 2026-11-28-panneau-et-profil, point 7) : l'envoi a répondu par un défi, l'opération n'est faite qu'une fois le code
 * validé. Comme le panneau de connexion, un état du module et un seul {@link CodeSheetHost} posé au niveau de l'app :
 * n'importe quel écran appelle {@link verifyByCode} sans rien afficher lui-même.
 */
type Request = { challenge: Challenge; resolve: (verified: boolean) => void };

let request: Request | null = null;
const listeners = new Set<() => void>();

function emit() {
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);

  return () => listeners.delete(listener);
}

/** Fin de la demande : `true`, le dernier code validé ; `false`, le panneau fermé avant. */
function settle(verified: boolean) {
  const current = request;
  request = null;
  emit();
  current?.resolve(verified);
}

/**
 * Ouvre l'étape du code pour `challenge` (le formulaire `auth.code?challenge=`) ; la promesse rend `true` une fois le
 * dernier code validé, `false` si le panneau est fermé avant. Une nouvelle demande clôt la précédente (`false`).
 */
export function verifyByCode(challenge: Challenge): Promise<boolean> {
  if (request !== null) {
    settle(false);
  }

  return new Promise((resolve) => {
    request = { challenge, resolve };
    emit();
  });
}

/** Ferme le panneau du code sans le valider (la croix, le fond ; tests). */
export function closeCodeSheet() {
  settle(false);
}

/** Le panneau du code est-il ouvert ? (tests) */
export function isCodeSheetOpen(): boolean {
  return request !== null;
}

/**
 * L'emplacement du panneau du code, posé une fois au niveau de l'app : à la taille de son contenu, sans titre (le
 * formulaire servi porte son sous-titre), le bandeau des messages par-dessus (le renvoi du code).
 */
export function CodeSheetHost() {
  const current = useSyncExternalStore(subscribe, () => request);
  const { setUser } = useAuth();

  if (current === null) {
    return null;
  }

  const { challenge } = current;

  return (
    <BottomSheet visible fitContent onClose={closeCodeSheet} overlay={<ToastHost announce={false} />} testID="code-sheet">
      <View style={styles.content}>
        <CodeStep
          // Un autre code attendu repart d'un champ vide.
          key={`${challenge.challenge}-${challenge.channel}`}
          challenge={challenge}
          onSubmit={async (values) => {
            const result = await verificationService.verify(challenge, String(values.code ?? ''), deviceName());

            if (result.kind === 'pending') {
              request = { ...current, challenge: result.challenge };
              emit();

              return;
            }
            // Le compte modifié (un numéro vérifié) : l'app le reprend.
            if (result.kind === 'user') {
              setUser(result.user);
            }
            settle(true);
          }}
        />
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  content: { padding: Spacing.four },
});
