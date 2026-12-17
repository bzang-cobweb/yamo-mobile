import { useContext, useState, type PropsWithChildren, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ERROR_COLOR } from '@/features/form/components/FieldShell';
import { useFormDefinition } from '@/features/form/hooks/useFormDefinition';
import type { FormValues } from '@/features/form/types';
import { BackHeader, type TitleAlign } from '@/shared/components/BackHeader';
import { FixedFooterLayout } from '@/shared/components/FixedFooterLayout';
import { BackStackProvider } from '@/shared/navigation/BackStack';
import { useModal } from '@/shared/navigation/modal';
import { ThemedText } from '@/shared/theme/components/themed-text';
import { ThemedView } from '@/shared/theme/components/themed-view';
import { MaxContentWidth, Spacing } from '@/shared/theme/theme';

import { ChallengeFlow } from '../components/ChallengeFlow';
import { useAuth } from '../hooks/useAuth';
import { profileFormService, profileSubmission, type ProfileSubmission } from '../services/ProfileFormService';
import type { Challenge } from '../types';
import { afterSuccess, SuccessHandlersContext, useSuccessHandlers } from '../utils/after-success';
import { backToProfile, backWithNotice } from '../utils/profile-notice';

/**
 * Mise en page d'un écran du profil : en-tête fixé en haut (flèche de retour, titre de
 * l'écran au centre), contenu qui défile dessous, au-dessus du clavier, et la barre
 * fixe du bouton d'envoi en bas.
 *
 * `scrolls={false}` : le contenu défile lui-même (une `List`), qui ne peut pas
 * être placée dans un `ScrollView` ; il reprend alors `profileContentStyle`.
 *
 * `onClose` : une page qui se ferme par une croix à droite, sans flèche (la page du code).
 * `onDismiss` : la première page d'une modale, fermée par une croix (décision 2026-11-29-app-formulaire-en-modale).
 * `onCloseAll` : une page suivante d'une modale, la flèche et la croix qui ferme la modale (décision
 * 2026-11-29-code-retour-et-alignement).
 * Le titre de la barre du haut est à gauche, sauf `titleAlign` donné : toutes les pages ouvertes depuis le menu du profil
 * (formulaires, sous-menus, listes), décision 2026-11-29-titre-a-gauche-pages-du-profil.
 */
export function ProfileScreenShell({
  title,
  subtitle = null,
  scrolls = true,
  onClose,
  onDismiss,
  onCloseAll,
  titleAlign = 'left',
  closable = true,
  children,
  right,
}: PropsWithChildren<{ title: string; /** Sous le titre, dans la barre (décision web 2026-12-14-pack-sous-titre-barre). */ subtitle?: string | null; scrolls?: boolean; onClose?: () => void; onDismiss?: () => void; onCloseAll?: () => void; titleAlign?: TitleAlign; closable?: boolean; /** À droite de la barre (le menu ⋮ d'un sous-menu servi). */ right?: ReactNode }>) {
  return (
    <ThemedView style={styles.container}>
      <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
        <BackStackProvider>
          <BackHeader title={title} subtitle={subtitle} right={right} onClose={onClose} onDismiss={onDismiss} onCloseAll={onCloseAll} titleAlign={titleAlign} closable={closable} />
          <View style={styles.safeArea}>
            {scrolls ? (
              // Un formulaire y place son bouton, fixé en bas ; le menu du bas est masqué
              // (décision 2026-11-19-contrat-bouton-fixe-formulaires).
              <FixedFooterLayout contentStyle={styles.content} bottomInset>
                {children}
              </FixedFooterLayout>
            ) : (
              <View style={styles.safeArea}>{children}</View>
            )}
          </View>
        </BackStackProvider>
      </SafeAreaView>
    </ThemedView>
  );
}

/**
 * Écran de tout formulaire du profil (`/profile/[form]`), sans le connaître
 * d'avance : l'API en donne le titre, affiché dans l'en-tête, les champs et
 * l'envoi (méthode, point d'API, suite au succès ; décision
 * 2026-11-17-formulaires-profil-generiques).
 *
 * Après l'envoi : retour au profil avec le message, ou retour à la liste d'où il a été ouvert.
 *
 * `record` : formulaire ouvert depuis un item d'une liste (décision
 * 2026-11-18-adresses-liste-generique), prérempli avec cet enregistrement.
 * `params` : les paramètres de la demande du formulaire (une action qui l'ouvre, décision
 * 2026-11-28-actions-sous-formulaire).
 */
export function ProfileFormScreen({
  form,
  record,
  params,
  page = false,
}: {
  form: string;
  record?: string;
  params?: Record<string, string>;
  /** En page, poussée dans la pile : la flèche de retour, pas la croix d'une modale (décision 2026-11-29-notifications-et-preferences-en-page). */
  page?: boolean;
}) {
  const definition = useFormDefinition(form, record, params);
  // Première page de la modale : la croix la ferme ; un formulaire ouvert depuis un autre, dans la modale : la flèche.
  const modal = useModal();

  return (
    // La barre du haut : le titre de navigation, sinon le titre (décision 2026-11-22-formulaire-titre-navigation).
    <ProfileScreenShell
      title={formTitle(definition.data)}
      // Sous le titre, comme dans un panneau (le nom du partenaire, décision web 2026-12-17-abonnement-partenaire-toujours-en-page).
      subtitle={definition.data?.navigation_subtitle ?? null}
      onDismiss={!page && modal.first ? modal.close : undefined}
      onCloseAll={page || modal.first ? undefined : modal.close}
      // Sans croix si le formulaire le sert (décision 2026-12-01-sans-croix-servi).
      closable={definition.data?.closable !== false}>
      <ProfileForm
        form={form}
        record={record}
        params={params}
        onDone={({ action, message }) => (action === 'back' ? backWithNotice(message) : backToProfile(message))}
      />
    </ProfileScreenShell>
  );
}

/**
 * Le titre d'un formulaire dans une barre : son titre de navigation, sinon son titre. Un titre de navigation servi vide
 * (`''`, et non `null`) : une barre sans titre (« enlever le titre du panel »).
 */
export function formTitle(definition: { navigation_title?: string | null; title?: string | null } | undefined): string {
  if (definition?.navigation_title === '') {
    return '';
  }

  return definition?.navigation_title || definition?.title || '';
}

/**
 * Le contenu d'un formulaire du profil, sans cadre : un écran (`ProfileFormScreen`) ou un panneau
 * (`FormSheet`) le pose dans le sien (décision 2026-11-26-formulaires-en-panneau).
 *
 * Selon la réponse : un code demandé → la page du code (décision 2026-11-28-app-page-du-code) ; le compte renvoyé → mis à
 * jour (langue comprise) ; puis la suite servie (`utils/after-success.ts`, la même que pour les actions sous le
 * formulaire) : `back` et `profile` reviennent à `onDone`, à qui revient la suite (revenir en arrière, fermer le
 * panneau) ; `sign-out` → message et déconnexion ; `stay` → le message ; `reload` → le message et le formulaire
 * rechargé. Un formulaire sans envoi exécutable affiche une erreur et n'envoie rien.
 */
export function ProfileForm({
  form,
  record,
  params,
  onDone,
}: {
  form: string;
  record?: string;
  params?: Record<string, string>;
  onDone: (success: ProfileSubmission['success']) => void;
}) {
  const { t, setUser } = useAuth();
  const definition = useFormDefinition(form, record, params);
  const submission = definition.data ? profileSubmission(definition.data.submit) : null;
  // Chaque rechargement (`reload`) remonte le formulaire, avec la définition à jour.
  const [generation, setGeneration] = useState(0);
  // `back` et `profile` reviennent à `onDone`, pour le bouton d'envoi comme pour les actions sous le formulaire.
  const screen = {
    back: (message: string) => onDone({ action: 'back', message }),
    profile: (message: string) => onDone({ action: 'profile', message }),
  };
  const handlers = { ...useSuccessHandlers(), ...screen };
  // Les suites de l'écran qui l'entoure (`close` d'un panneau) restent valables sous lui, `back` et `profile` en plus.
  const inherited = useContext(SuccessHandlersContext);

  async function succeed({ success }: ProfileSubmission, next: string | null = null) {
    await afterSuccess(
      success,
      {
        ...handlers,
        reload: () => {
          void definition.refetch().then(() => setGeneration((current) => current + 1));
        },
      },
      next,
    );
  }

  async function start(values: FormValues): Promise<Challenge | null> {
    if (submission === null) {
      return null;
    }

    const result = await profileFormService.submit(submission, values);

    if (result.kind === 'challenge') {
      return result.challenge;
    }

    if (result.kind === 'user') {
      setUser(result.user);
    }

    await succeed(submission, result.kind === 'next' ? result.link : null);

    return null;
  }

  // Un envoi inconnu de l'app : l'erreur, sauf sans bouton d'envoi (une page qui ne fait que montrer, comme
  // « Conditions et confidentialité ») : rien n'est envoyé (décision 2026-11-29-formulaire-sans-bouton-sans-envoi).
  return definition.data && submission === null && definition.data.submit.hidden !== true ? (
    <ThemedText style={styles.error} accessibilityRole="alert" testID="profile-form-unsupported">
      {t('error.unknown')}
    </ThemedText>
  ) : (
    <SuccessHandlersContext.Provider value={{ ...inherited, ...screen }}>
      <ChallengeFlow
        key={generation}
        hideFormTitle
        form={form}
        record={record}
        params={params}
        start={start}
        // La page du code garde le titre de ce formulaire (décision 2026-11-29-titre-du-code).
        title={definition.data ? formTitle(definition.data) : undefined}
      onVerified={async (result) => {
        if (result.kind === 'user' && submission !== null) {
          // Un compte supprimé (suite « sign-out ») n'est pas remis dans l'app : elle se déconnecte (décision
          // 2026-11-27-confidentialite).
          if (submission.success.action !== 'sign-out') {
            setUser(result.user);
          }
          await succeed(submission);
        }
      }}
      />
    </SuccessHandlersContext.Provider>
  );
}

/** Marges et largeur du contenu d'un écran du profil. */
export const profileContentStyle = {
  width: '100%',
  maxWidth: MaxContentWidth / 2,
  alignSelf: 'center',
  padding: Spacing.four,
} as const;

const styles = StyleSheet.create({
  container: { flex: 1 },
  safeArea: { flex: 1 },
  content: { ...profileContentStyle, gap: Spacing.three },
  error: { color: ERROR_COLOR, textAlign: 'center' },
});
