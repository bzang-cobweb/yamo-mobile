import { router } from 'expo-router';
import { useEffect, useState, type ReactNode } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { FormLoader } from '@/features/form/components/FormLoader';
import type { FormDefinition, FormTarget, FormValues } from '@/features/form/types';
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

/**
 * Les pages de départ du panneau (décision 2026-11-30-connexion-et-inscription-separees) : « Bon retour » (un dernier
 * moyen mémorisé), « Se connecter », « S'inscrire », « Mot de passe oublié ». `values` : ce qui avait été saisi,
 * retrouvé en revenant (la flèche, « Essayez autrement ») ou en passant d'une page à l'autre.
 */
type StartStep =
  | { kind: 'welcome' }
  | { kind: 'signin'; values?: FormValues }
  | { kind: 'signup'; values?: FormValues }
  | { kind: 'forgot'; values?: FormValues };

/** Le mot de passe choisi après le code de l'inscription : nouveau compte (`register`) ou compte sans mot de passe (`create`). */
type PasswordStep = { kind: 'password'; challenge: string; channel: LoginChannel; back: StartStep };

type Step =
  | StartStep
  | { kind: 'code'; challenge: Challenge; back: StartStep }
  | PasswordStep
  // `back` : le nouveau mot de passe, que la flèche retrouve (décision 2026-11-30-inscription-retour-au-mot-de-passe).
  | { kind: 'register'; challenge: string; channel: LoginChannel; back: PasswordStep }
  // Le nouveau mot de passe d'un mot de passe oublié, après son code.
  | { kind: 'reset'; challenge: string; back: StartStep }
  | { kind: 'restore'; challenge: string; deletionDate: string };

/**
 * L'en-tête du panneau à l'étape affichée (contrat 2026-11-28-panneau-et-profil) : `title`, le titre de panneau servi
 * avec le formulaire de l'étape (`navigation_title`), « Se connecter » pour « Bon retour » et la récupération du
 * compte ; `onBack`, la flèche de retour.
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
 * Le panneau de connexion (décision 2026-11-30-connexion-et-inscription-separees), deux pages et leurs suites :
 * - « Se connecter » (`auth.login`) : identifiant et mot de passe, puis un code, qui connecte (ou propose de récupérer
 *   un compte en attente de suppression) ;
 * - « Bon retour » (l'appareil se souvient du dernier moyen) : un code, qui connecte directement ;
 * - « S'inscrire » (`auth.register.start`) : identifiant, code, mot de passe à choisir, puis « Entrez vos
 *   informations » ; un identifiant qui a déjà un compte revient à « Se connecter », pré-rempli ;
 * - « Mot de passe oublié » (`auth.password.forgot`) : identifiant, code, nouveau mot de passe, puis « Se connecter »,
 *   pré-rempli.
 * Les liens sous les formulaires passent de l'une à l'autre. Connecté : le dernier moyen est mémorisé, la session
 * ouverte.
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
        setStep(read === null ? { kind: 'signin' } : { kind: 'welcome' });
      }
    });

    return () => {
      active = false;
    };
  }, []);

  if (step === null || memory === undefined) {
    return frame(NO_HEADER, <ActivityIndicator style={styles.loading} accessibilityLabel={t('form.loading')} testID="auth-loading" />);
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

  /** Le titre de barre d'une page de départ : celui de son formulaire, « Se connecter » pour « Bon retour ». */
  function titleOf(start: StartStep): string {
    return start.kind === 'welcome' ? t('auth.panel.signIn') : (titles[START_FORMS[start.kind]] ?? '');
  }

  /** La page de départ du panneau : « Bon retour » si l'appareil se souvient d'un compte, sinon « Se connecter ». */
  function first(): StartStep {
    return memory === null ? { kind: 'signin' } : { kind: 'welcome' };
  }

  /** Une page ouverte par un lien sous un formulaire, avec l'identifiant déjà saisi. */
  function open(target: FormTarget, values?: FormValues) {
    const identifier = identifierOf(values);
    if (target.name === START_FORMS.signup) {
      setStep({ kind: 'signup', values: identifier });
    } else if (target.name === START_FORMS.forgot) {
      setStep({ kind: 'forgot', values: identifier });
    } else {
      setStep({ kind: 'signin', values: identifier });
    }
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
        setStep(first());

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

  /** Le logo au-dessus d'une page de départ (décision 2026-11-28-app-logo-connexion). */
  function withLogo(body: ReactNode) {
    return (
      <View style={styles.step}>
        <BrandLogo variant="symbol" height={LOGO_HEIGHT} style={styles.logo} testID="auth-logo" />
        {body}
      </View>
    );
  }

  /** Les valeurs par défaut d'un formulaire d'identifiant : l'indicatif mémorisé, puis ce qui avait été saisi. */
  function defaultsOf(values?: FormValues): FormValues {
    return { ...(phoneCountry ? { phone_country: phoneCountry } : {}), ...values };
  }

  if (step.kind === 'welcome' && memory !== null) {
    // « Bon retour » (mémoire de l'appareil) : le logo, le titre « Se connecter » (décision 2026-11-30-titre-bon-retour) ;
    // le code connecte directement (décision 2026-11-30-connexion-et-inscription-separees).
    return frame(
      { title: t('auth.panel.signIn'), onBack: null },
      withLogo(
        <WelcomeBackStep
          memory={memory}
          onContinue={async () => {
            const values = loginValuesFor(memory, memory.channel);
            if (values !== null) {
              setStep({ kind: 'code', challenge: await loginService.loginByCode(values), back: { kind: 'welcome' } });
            }
          }}
          onNotYou={() => {
            // Le panneau oublie le compte mémorisé, l'appareil le garde : il n'est remplacé que par une connexion
            // réussie avec un autre compte (décision 2026-11-28-app-memoire-gardee).
            setMemory(null);
            setStep({ kind: 'signin' });
          }}
        />,
      ),
    );
  }

  if (step.kind === 'welcome' || step.kind === 'signin') {
    const values = step.kind === 'signin' ? step.values : undefined;

    // « Se connecter » : identifiant et mot de passe, puis un code.
    return frame(
      served(START_FORMS.signin, null),
      withLogo(
        <FormLoader
          key="signin"
          name={START_FORMS.signin}
          defaults={defaultsOf(values)}
          onDefinition={remember}
          onOpenForm={(target, typed) => open(target, typed)}
          onSubmit={async (submitted) => {
            // Le bon mot de passe envoie un code ; validé, il connecte (décision 2026-11-30-connexion-et-inscription-separees).
            const challenge = await loginService.login(submitted);
            setStep({ kind: 'code', challenge, back: { kind: 'signin', values: identifierOf(submitted) } });
          }}
        />,
      ),
    );
  }

  if (step.kind === 'signup' || step.kind === 'forgot') {
    const { kind, values } = step;
    const form = START_FORMS[kind];

    // « S'inscrire » ou « Mot de passe oublié » : l'identifiant, puis un code ; la flèche revient à « Se connecter ».
    const body = (
      <FormLoader
        key={kind}
        name={form}
        defaults={defaultsOf(values)}
        onDefinition={remember}
        onOpenForm={(target, typed) => open(target, typed)}
        onSubmit={async (submitted) => {
          const challenge = kind === 'signup' ? await loginService.registerStart(submitted) : await loginService.forgotPassword(submitted);
          setStep({ kind: 'code', challenge, back: { kind, values: identifierOf(submitted) } });
        }}
      />
    );

    return frame(served(form, () => setStep({ kind: 'signin', values: identifierOf(values) })), kind === 'signup' ? withLogo(body) : body);
  }

  if (step.kind === 'code') {
    const { challenge, back } = step;
    const backValues = back.kind === 'welcome' ? undefined : back.values;

    // Le titre et la flèche de la page qui a envoyé le code (décisions 2026-11-30-code-garde-le-titre-de-connexion,
    // 2026-11-30-titre-bon-retour) ; en haut du panneau (décision 2026-11-30-connexion-en-haut-a-gauche).
    return frame(
      { title: titleOf(back), onBack: () => setStep(back), top: true },
      <CodeForm
        challenge={challenge}
        testID="auth-code"
        onDefinition={remember}
        // « Essayez autrement » : la page d'avant, vide, pour un autre identifiant ; depuis « Bon retour », « Se connecter »
        // (décisions 2026-11-30-essayer-une-autre-methode, 2026-11-30-connexion-et-inscription-separees).
        onOpenForm={() => setStep(back.kind === 'welcome' ? { kind: 'signin' } : { kind: back.kind })}
        onVerified={async (result: VerifyResult) => {
          const used = channelOf(challenge.channel);
          if (result.kind === 'session') {
            await finish(result.session, used);
          } else if (result.kind === 'restore') {
            setStep({ kind: 'restore', challenge: result.challenge, deletionDate: result.deletionDate });
          } else if (result.kind === 'exists') {
            // L'identifiant a déjà un compte : « Se connecter », pré-rempli.
            showToast(t('auth.accountExists'));
            setStep({ kind: 'signin', values: backValues });
          } else if (result.kind === 'password' && back.kind === 'forgot') {
            setStep({ kind: 'reset', challenge: result.challenge, back });
          } else if (result.kind === 'password') {
            setStep({ kind: 'password', challenge: result.challenge, channel: used, back });
          } else if (result.kind === 'pending') {
            setStep({ ...step, challenge: result.challenge });
          }
        }}
      />,
    );
  }

  if (step.kind === 'reset') {
    const { challenge, back } = step;
    const values = back.kind === 'welcome' ? undefined : back.values;

    // Le nouveau mot de passe, puis « Se connecter », pré-rempli : on se connecte avec lui.
    return frame(
      { ...served(RESET_PASSWORD, () => setStep(back)), top: true },
      <FormLoader
        key="reset"
        name={RESET_PASSWORD}
        params={{ challenge }}
        onDefinition={remember}
        onSubmit={(submitted) =>
          guard(async () => {
            await loginService.resetPassword(challenge, submitted);
            showToast(t('auth.passwordChanged'));
            setStep({ kind: 'signin', values });
          })
        }
      />,
    );
  }

  if (step.kind === 'password') {
    const { challenge, channel, back } = step;

    // Le mot de passe à choisir après le code de l'inscription ; en haut du panneau.
    return frame(
      { ...served(NEW_PASSWORD, () => setStep(back)), top: true },
      <View style={styles.step}>
        <FormLoader
          key={`${NEW_PASSWORD}-${challenge}`}
          name={NEW_PASSWORD}
          params={{ challenge }}
          onDefinition={remember}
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

/** Les formulaires des pages de départ. */
const START_FORMS = { signin: 'auth.login', signup: 'auth.register.start', forgot: 'auth.password.forgot' } as const;

/** Le nouveau mot de passe d'un mot de passe oublié. */
const RESET_PASSWORD = 'auth.password.reset';

/** Le mot de passe à choisir après le code de l'inscription. */
const NEW_PASSWORD = 'auth.session.new-password';

/** Le chargement : un panneau sans titre ni retour. */
const NO_HEADER: AuthHeader = { title: '', onBack: null };

/** Hauteur du logo au-dessus des pages de départ. */
const LOGO_HEIGHT = 56;

/** L'identifiant seul de ce qui avait été saisi (sans le mot de passe), pour pré-remplir une autre page. */
function identifierOf(values?: FormValues): FormValues | undefined {
  if (values === undefined) {
    return undefined;
  }
  const { password: _password, ...identifier } = values;

  return identifier;
}

const styles = StyleSheet.create({
  loading: { paddingVertical: Spacing.four },
  step: { gap: Spacing.three },
  // Le logo un peu détaché du titre du formulaire, en plus de l'écart entre les blocs.
  logo: { alignSelf: 'center', marginBottom: Spacing.four },
});
