import { router } from 'expo-router';
import { useEffect, useState, type ReactNode } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { formParams } from '@/features/form/components/DynamicForm';
import { FormLoader } from '@/features/form/components/FormLoader';
import type { FormDefinition, FormValues } from '@/features/form/types';
import { ApiError } from '@/shared/api/errors';
import { BrandLogo } from '@/shared/brand/BrandLogo';
import { showToast } from '@/shared/components/Toast';
import { Spacing } from '@/shared/theme/theme';

import { useAuth } from '../hooks/useAuth';
import { loginService } from '../services/LoginService';
import { registerService } from '../services/RegisterService';
import { sessionService } from '../services/SessionService';
import type { Challenge, LoginChannel, Session, VerifyResult } from '../types';
import { deviceName } from '../utils/device-name';
import { channelOf, loginValuesFor, readLastPhoneCountry, readLastSignIn, saveLastSignIn, type LastSignIn } from '../utils/last-sign-in';
import { CodeForm } from './CodeForm';
import { RestoreAccountPrompt } from './RestoreAccountPrompt';
import { WelcomeBackStep } from './WelcomeBackStep';

/** Le début du parcours : « Bon retour » (un dernier moyen mémorisé) ou le formulaire `auth.login`. */
/** `values` : ce qui avait été saisi, retrouvé en revenant du code. */
type StartStep = { kind: 'welcome' } | { kind: 'form'; values?: FormValues };

/**
 * L'étape du mot de passe : le formulaire affiché (`auth.session.password`, ou `auth.session.new-password`) et ses
 * paramètres (le défi, `reset`) ; `back` : le formulaire d'avant, quand une action en a ouvert un autre (« Mot de passe
 * oublié ? »), que la flèche retrouve.
 */
type PasswordStep = { kind: 'password'; challenge: string; channel: LoginChannel; form: string; params: Record<string, string>; back: PasswordStep | null };

type Step =
  | StartStep
  | { kind: 'code'; challenge: Challenge; back: StartStep }
  | PasswordStep
  // `back` : le nouveau mot de passe, que la flèche retrouve (décision 2026-11-30-inscription-retour-au-mot-de-passe).
  | { kind: 'register'; challenge: string; channel: LoginChannel; back: PasswordStep }
  | { kind: 'restore'; challenge: string; deletionDate: string };

/**
 * L'en-tête du panneau à l'étape affichée (contrat 2026-11-28-panneau-et-profil) : `title`, le titre de panneau servi
 * avec le formulaire de l'étape (`navigation_title`, vide s'il n'y en a pas : la connexion ; décision
 * 2026-11-28-actions-sous-formulaire), « Se connecter » pour « Bon retour » et la récupération du compte ;
 * `onBack`, la flèche de retour (le code ; un formulaire ouvert par une action).
 */
export type AuthHeader = {
  title: string;
  onBack: (() => void) | null;
  /** Le contenu en haut du panneau plutôt que centré verticalement : le code, les mots de passe, l'inscription
   *  (décision 2026-11-30-connexion-en-haut-a-gauche). */
  top?: boolean;
};

type Props = {
  /** Connecté : le panneau se ferme. */
  onDone: () => void;
  /** Le cadre (le panneau) autour de l'étape, avec l'en-tête de l'étape. */
  frame: (header: AuthHeader, body: ReactNode) => ReactNode;
};

/**
 * Se connecter ou s'inscrire (contrat 2026-11-28-connexion-panneau, décision 2026-11-28-app-connexion-panneau) :
 * identifiant → code → mot de passe → (inscription). Au départ, « Bon retour » si l'appareil se souvient du dernier
 * moyen, sinon le formulaire `auth.login` (l'indicatif mémorisé par défaut). Le code part toujours ; c'est après lui que
 * le serveur dit la suite : le mot de passe du compte (« Mot de passe oublié ? », servi sous le formulaire, ouvre à sa
 * place celui d'un nouveau, envoyé de même), un mot de passe
 * à créer (compte sans mot de passe, ou pas de compte), puis l'inscription. Un compte en attente de suppression propose
 * d'abord d'être récupéré. Connecté : le dernier moyen est mémorisé, la session ouverte.
 */
export function AuthFlow({ onDone, frame }: Props) {
  const { signIn, t } = useAuth();
  // `undefined` : la mémoire de l'appareil n'est pas encore lue.
  const [memory, setMemory] = useState<LastSignIn | null | undefined>(undefined);
  const [step, setStep] = useState<Step | null>(null);
  // L'indicatif du dernier numéro mémorisé : celui du formulaire, sinon celui servi (le pays courant).
  const [phoneCountry, setPhoneCountry] = useState<string | null>(null);
  // Le titre de panneau servi avec chaque formulaire chargé (`navigation_title`), par nom de formulaire.
  const [titles, setTitles] = useState<Record<string, string>>({});

  useEffect(() => {
    let active = true;
    Promise.all([readLastSignIn(), readLastPhoneCountry()]).then(([read, country]) => {
      if (active) {
        setMemory(read);
        setPhoneCountry(country ?? read?.phone_country ?? null);
        setStep(read === null ? { kind: 'form' } : { kind: 'welcome' });
      }
    });

    return () => {
      active = false;
    };
  }, []);

  if (step === null || memory === undefined) {
    return frame(NO_HEADER, <ActivityIndicator style={styles.loading} accessibilityLabel={t('form.loading')} testID="auth-loading" />);
  }

  /** Un code envoyé : l'étape du code, qui revient à `back`. */
  async function login(values: FormValues, back: StartStep) {
    const challenge = await loginService.login(values);
    setStep({ kind: 'code', challenge, back });
  }

  /** Retient le titre de panneau servi avec un formulaire chargé. */
  function remember(definition: FormDefinition) {
    const title = definition.navigation_title ?? '';
    setTitles((current) => (current[definition.name] === title ? current : { ...current, [definition.name]: title }));
  }

  /** L'en-tête d'une étape formulaire : le titre servi avec `form` (vide tant qu'il n'est pas chargé). */
  function served(form: string, onBack: (() => void) | null): AuthHeader {
    return { title: titles[form] ?? '', onBack };
  }

  /**
   * Le défi n'est plus valable (expiré, déjà servi, trop d'essais : erreur sur `code`, décision
   * 2026-11-28-connexion-panneau) : le message dans le bandeau, puis le début du parcours. Sinon l'erreur repart
   * vers le formulaire (erreurs de ses champs).
   */
  async function guard(action: () => Promise<void>) {
    try {
      await action();
    } catch (error) {
      if (error instanceof ApiError && error.errors.code !== undefined) {
        showToast(error.errors.code[0] ?? error.message, 'danger');
        setStep(memory === null ? { kind: 'form' } : { kind: 'welcome' });

        return;
      }
      throw error;
    }
  }

  /** Connecté : le dernier moyen mémorisé, la session ouverte, le panneau fermé, et toujours l'accueil. */
  async function finish(session: Session, channel: LoginChannel) {
    await saveLastSignIn(session.user, channel);
    await signIn(session);
    onDone();
    router.dismissTo('/');
  }

  /** Le logo au-dessus du début du parcours (décision 2026-11-28-app-logo-connexion). */
  function withLogo(body: ReactNode) {
    return (
      <View style={styles.step}>
        <BrandLogo variant="symbol" height={LOGO_HEIGHT} style={styles.logo} testID="auth-logo" />
        {body}
      </View>
    );
  }

  if (step.kind === 'welcome' && memory !== null) {
    // « Bon retour » (mémoire de l'appareil) : le logo aussi ; le titre « Se connecter » (décision
    // 2026-11-30-titre-bon-retour).
    return frame(
      { title: t('auth.panel.signIn'), onBack: null },
      withLogo(
        <WelcomeBackStep
          memory={memory}
          onContinue={async () => {
            const values = loginValuesFor(memory, memory.channel);
            if (values !== null) {
              await login(values, { kind: 'welcome' });
            }
          }}
          onNotYou={() => {
            // Le panneau oublie le compte mémorisé, l'appareil le garde : il n'est remplacé que par une connexion
            // réussie avec un autre compte (décision 2026-11-28-app-memoire-gardee).
            setMemory(null);
            setStep({ kind: 'form' });
          }}
        />,
      ),
    );
  }

  if (step.kind === 'welcome' || step.kind === 'form') {
    // L'indicatif du dernier numéro mémorisé, ce qui avait été saisi.
    const defaults: FormValues = {
      ...(phoneCountry ? { phone_country: phoneCountry } : {}),
      ...(step.kind === 'form' ? step.values : {}),
    };

    const form = (
      <FormLoader key="login" name="auth.login" defaults={defaults} onDefinition={remember} onSubmit={(values) => login(values, { kind: 'form', values })} />
    );

    return frame(served('auth.login', null), withLogo(form));
  }

  if (step.kind === 'code') {
    const { challenge, back } = step;

    // Le retour, la flèche de l'en-tête du panneau (à la place du lien « Étape précédente ») ; le titre de l'étape qui
    // a envoyé le code : « Se connecter ou s'inscrire » depuis le formulaire, « Se connecter » depuis « Bon retour »
    // (décisions 2026-11-30-code-garde-le-titre-de-connexion, 2026-11-30-titre-bon-retour).
    // En haut du panneau, pas centré (décision 2026-11-30-connexion-en-haut-a-gauche).
    return frame(
      { ...(back.kind === 'form' ? served('auth.login', () => setStep(back)) : { title: t('auth.panel.signIn'), onBack: () => setStep(back) }), top: true },
      <CodeForm
        challenge={challenge}
        testID="auth-code"
        onDefinition={remember}
        onVerified={async (result: VerifyResult) => {
          const used = channelOf(challenge.channel);
          if (result.kind === 'password') {
            const form = result.mode === 'sign-in' ? 'auth.session.password' : NEW_PASSWORD;
            setStep({ kind: 'password', challenge: result.challenge, channel: used, form, params: { challenge: result.challenge }, back: null });
          } else if (result.kind === 'restore') {
            setStep({ kind: 'restore', challenge: result.challenge, deletionDate: result.deletionDate });
          } else if (result.kind === 'session') {
            await finish(result.session, used);
          } else if (result.kind === 'pending') {
            setStep({ ...step, challenge: result.challenge });
          }
        }}
      />,
    );
  }

  if (step.kind === 'password') {
    const { challenge, channel, form, params, back } = step;

    // Un compte avec mot de passe le donne ; sinon il en choisit un, confirmé. « Mot de passe oublié ? », servi sous
    // le formulaire, ouvre celui du nouveau mot de passe à sa place (`?challenge=…&reset=1`) : le même envoi, avec
    // `reset` dans les valeurs (champ caché) ; la flèche revient au formulaire d'avant.
    // En haut du panneau, pas centré (décision 2026-11-30-connexion-en-haut-a-gauche).
    return frame(
      { ...served(form, back === null ? null : () => setStep(back)), top: true },
      <View style={styles.step}>
        <FormLoader
          key={`${form}-${JSON.stringify(params)}`}
          name={form}
          params={params}
          onDefinition={remember}
          onOpenForm={(target) => setStep({ ...step, form: target.name, params: formParams(target.params), back: step })}
          onSubmit={(values) =>
            guard(async () => {
              const result = await sessionService.open(challenge, values, deviceName());
              if (result.kind === 'session') {
                await finish(result.session, channel);
              } else {
                setStep({ kind: 'register', challenge: result.challenge, channel, back: step });
              }
            })
          }
        />
      </View>,
    );
  }

  if (step.kind === 'register') {
    const { challenge, channel, back } = step;

    // La flèche revient au nouveau mot de passe : le même défi, renvoyé, remplace le mot de passe retenu.
    return frame(
      { ...served('auth.register', () => setStep(back)), top: true },
      <FormLoader
        name="auth.register"
        params={{ channel }}
        onDefinition={remember}
        // L'indicatif mémorisé pour l'autre contact, comme à la connexion.
        defaults={phoneCountry ? { phone_country: phoneCountry } : undefined}
        onSubmit={(values) => guard(async () => finish(await registerService.register(challenge, values, deviceName()), channel))}
      />,
    );
  }

  // Un compte à récupérer : c'est une connexion, « Se connecter ».
  return frame({ title: t('auth.panel.signIn'), onBack: null }, <RestoreAccountPrompt challenge={step.challenge} deletionDate={step.deletionDate} onCancel={onDone} />);
}

/** Le formulaire d'un nouveau mot de passe (compte sans mot de passe, inscription, « Mot de passe oublié ? »). */
const NEW_PASSWORD = 'auth.session.new-password';

/** Le formulaire de connexion, « Bon retour », le chargement : un panneau sans titre ni retour. */
const NO_HEADER: AuthHeader = { title: '', onBack: null };

/** Hauteur du logo au-dessus du formulaire de connexion, sans mémoire de l'appareil. */
const LOGO_HEIGHT = 56;

const styles = StyleSheet.create({
  loading: { paddingVertical: Spacing.four },
  step: { gap: Spacing.three },
  // Le logo un peu détaché du titre du formulaire, en plus de l'écart entre les blocs.
  logo: { alignSelf: 'center', marginBottom: Spacing.four },
});
