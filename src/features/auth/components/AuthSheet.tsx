import { useEffect, useSyncExternalStore } from 'react';
import { StyleSheet } from 'react-native';

import { BottomSheet } from '@/shared/components/BottomSheet';
import { FixedFooterLayout } from '@/shared/components/FixedFooterLayout';
import { ToastHost } from '@/shared/components/Toast';
import { MaxContentWidth, Spacing } from '@/shared/theme/theme';

import { useAuth } from '../hooks/useAuth';
import { AuthFlow } from './AuthFlow';

/**
 * « Se connecter ou s'inscrire » dans un panneau à sa taille maximale, le même depuis toute l'app (décision
 * 2026-11-28-app-connexion-panneau) : le bouton des onglets d'un visiteur, « Réserver » ou le bouton d'une section de
 * la fiche, « Devenir partenaire »… appellent {@link openAuthSheet} ; l'unique {@link AuthSheetHost}, posé une fois au
 * niveau de l'app, affiche le parcours. Comme le bandeau des messages : un état du module, sans fournisseur à traverser.
 */
let open = false;
const listeners = new Set<() => void>();

function emit() {
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);

  return () => listeners.delete(listener);
}

/** Ouvre le panneau de connexion (sans effet pour un membre déjà connecté). */
export function openAuthSheet() {
  open = true;
  emit();
}

/** Ferme le panneau (la croix, le fond, la connexion achevée). */
export function closeAuthSheet() {
  open = false;
  emit();
}

/** Le panneau est-il ouvert ? (tests) */
export function isAuthSheetOpen(): boolean {
  return open;
}

/**
 * L'emplacement du panneau, posé une fois au niveau de toute l'app. Le parcours naît à chaque ouverture : il repart de
 * « Bon retour » ou du formulaire. Connecté, rien ne s'affiche.
 */
export function AuthSheetHost() {
  const visible = useSyncExternalStore(subscribe, () => open);
  const { user } = useAuth();

  // Connecté par un autre chemin (compte récupéré) : le panneau ne revient pas après une déconnexion.
  useEffect(() => {
    if (user !== null && open) {
      closeAuthSheet();
    }
  }, [user, visible]);

  if (!visible || user !== null) {
    return null;
  }

  // Le titre et le retour de l'en-tête suivent l'étape (contrat 2026-11-28-panneau-et-profil).
  return (
    <AuthFlow
      onDone={closeAuthSheet}
      frame={(header, body) => (
        <BottomSheet visible title={header.title} onBack={header.onBack ?? undefined} onClose={closeAuthSheet} overlay={<ToastHost announce={false} />} testID="auth-sheet">
          <FixedFooterLayout contentStyle={[styles.content, header.top === true && styles.top]} testID="auth-sheet-scroll">
            {body}
          </FixedFooterLayout>
        </BottomSheet>
      )}
    />
  );
}

const styles = StyleSheet.create({
  // Le contenu centré verticalement dans le panneau : la connexion et « Bon retour » (décision 2026-11-28-app-connexion-centree).
  content: { width: '100%', maxWidth: MaxContentWidth / 2, alignSelf: 'center', justifyContent: 'center', gap: Spacing.three, padding: Spacing.four },
  // Une étape en haut du panneau : le code, les mots de passe, l'inscription (décision 2026-11-30-connexion-en-haut-a-gauche).
  top: { justifyContent: 'flex-start' },
});
