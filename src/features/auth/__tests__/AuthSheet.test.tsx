import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import { router } from 'expo-router';
import { StyleSheet } from 'react-native';

import type { FormAction, FormDefinition, FormFieldDefinition } from '@/features/form/types';
import { ApiError } from '@/shared/api/errors';
import { currentToast, hideToast } from '@/shared/components/Toast';
import { I18nContext } from '@/shared/i18n/I18nContext';
import { TEST_I18N } from '@/shared/i18n/test-messages';

import { AuthSheetHost, closeAuthSheet, isAuthSheetOpen, openAuthSheet } from '../components/AuthSheet';
import { loginService } from '../services/LoginService';
import { profileFormService } from '../services/ProfileFormService';
import { registerService } from '../services/RegisterService';
import { sessionService } from '../services/SessionService';
import { verificationService } from '../services/VerificationService';
import type { Challenge, User } from '../types';
import { readLastSignIn, saveLastSignIn } from '../utils/last-sign-in';

// Le panneau de connexion, deux pages et leurs suites (décision 2026-11-30-connexion-et-inscription-separees) :
// « Se connecter » (identifiant et mot de passe), « Bon retour » (un code qui connecte), « S'inscrire » (code, mot de
// passe, informations), « Mot de passe oublié » (code, nouveau mot de passe). L'API est simulée ; les formulaires sont
// les vrais (`FormLoader`, `DynamicForm`), avec des définitions servies par un `formService` simulé.
jest.mock('@/shared/config', () => ({ API_URL: 'http://api.test' }));
jest.mock('expo-symbols', () => ({ SymbolView: () => null }));
jest.mock('expo-router', () => ({ router: { push: jest.fn(), replace: jest.fn(), back: jest.fn(), dismissTo: jest.fn(), canGoBack: () => true } }));
jest.mock('react-native-safe-area-context', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');

  return { SafeAreaView: View, SafeAreaProvider: View, useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }) };
});
jest.mock('../utils/device-name', () => ({ deviceName: () => 'iPhone' }));

const mockStore = new Map<string, string>();
jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(async (key: string) => mockStore.get(key) ?? null),
  setItemAsync: jest.fn(async (key: string, value: string) => void mockStore.set(key, value)),
  deleteItemAsync: jest.fn(async (key: string) => void mockStore.delete(key)),
}));

const mockSignIn = jest.fn();
jest.mock('../hooks/useAuth', () => {
  const { TEST_I18N: i18n } = jest.requireActual<typeof import('@/shared/i18n/test-messages')>('@/shared/i18n/test-messages');

  return { useAuth: () => ({ user: null, signIn: mockSignIn, t: i18n.t }) };
});
jest.mock('../services/LoginService', () => ({
  loginService: { login: jest.fn(), loginByCode: jest.fn(), registerStart: jest.fn(), forgotPassword: jest.fn(), resetPassword: jest.fn() },
}));
jest.mock('../services/VerificationService', () => ({ verificationService: { verify: jest.fn(), resend: jest.fn() } }));
jest.mock('../services/SessionService', () => ({ sessionService: { open: jest.fn() } }));
jest.mock('../services/RegisterService', () => ({ registerService: { register: jest.fn() } }));
// Les actions sous le code appellent la route servie : l'envoi simulé, la lecture de l'envoi réelle.
jest.mock('../services/ProfileFormService', () => ({
  ...jest.requireActual<typeof import('../services/ProfileFormService')>('../services/ProfileFormService'),
  profileFormService: { submit: jest.fn() },
}));

function field(overrides: Partial<FormFieldDefinition> & Pick<FormFieldDefinition, 'name' | 'type'>): FormFieldDefinition {
  return { label: overrides.name, placeholder: null, help: null, required: false, default: null, options: [], ...overrides };
}

function form(name: string, title: string | null, submit: string, fields: FormFieldDefinition[]): FormDefinition {
  // Les formulaires du panneau servent `submit.inline` : le bouton sous les champs (décision 2026-11-28-bouton-dans-le-contenu).
  return { name, title, subtitle: null, title_align: 'center', submit: { label: submit, inline: true }, fields };
}

/** Les défis connus du serveur simulé : `auth.code?challenge=` sert leur titre et leur sous-titre. */
const DESTINATIONS: Record<string, string> = { 'c-email': 'Nous avons envoyé un code à a•••@example.com.', 'c-sms': 'Nous avons envoyé un SMS au +41 ••• 67.' };

/**
 * Les actions sous le code, comme le serveur les sert (décision 2026-11-28-actions-sous-formulaire) : « Envoyer un
 * nouveau code », et « Essayez autrement » (décision 2026-11-30-essayer-une-autre-methode).
 */
function codeActions(challenge: string): FormAction[] {
  return [
    {
      type: 'link',
      key: 'resend',
      label: 'Envoyer un nouveau code',
      prefix: "Vous ne l'avez pas reçu ?",
      submission: { method: 'POST', endpoint: '/v1/auth/codes/resend', destructive: false, success: { action: 'stay', message: 'Nouveau code envoyé.' }, body: { challenge } },
    },
    { type: 'button', key: 'another-way', label: 'Essayez autrement', spaced: true, form: { name: 'auth.login', params: {} } },
  ];
}

/** Le mot de passe à choisir après le code de l'inscription. */
const NEW_PASSWORD = 'auth.session.new-password';

/** Le nouveau mot de passe d'un mot de passe oublié. */
const RESET_PASSWORD = 'auth.password.reset';

const COUNTRIES = [
  { value: 'CM', label: 'Cameroun', hint: '+237' },
  { value: 'CH', label: 'Suisse', hint: '+41' },
];

/** L'identifiant (e-mail ou téléphone), commun aux pages de départ. */
function identifierFields(): FormFieldDefinition[] {
  return [
    field({ name: 'channel', type: 'segmented', default: 'email', options: [{ value: 'email', label: 'E-mail' }, { value: 'phone', label: 'Téléphone' }] }),
    field({ name: 'email', type: 'email', visible_when: { field: 'channel', value: 'email' } }),
    field({ name: 'phone', type: 'phone', default: { country: 'CM', number: null }, options: COUNTRIES, visible_when: { field: 'channel', value: 'phone' } }),
  ];
}

/** Les formulaires servis (décision 2026-11-30-connexion-et-inscription-separees). */
function definition(name: string, params: Record<string, string>): FormDefinition {
  switch (name) {
    case 'auth.login':
      // « Se connecter » : identifiant et mot de passe ; sous le formulaire, « Mot de passe oublié ? » et « S'inscrire »,
      // détaché (décision 2026-11-30-action-espacee).
      return {
        // Sans titre de contenu : la barre dit « Se connecter ».
        ...form('auth.login', null, 'Se connecter', [...identifierFields(), field({ name: 'password', type: 'password' })]),
        navigation_title: 'Se connecter',
        after_submit: [
          { type: 'link', key: 'forgot-password', label: 'Mot de passe oublié ?', form: { name: 'auth.password.forgot', params: {} } },
          { type: 'button', key: 'sign-up', label: "S'inscrire", spaced: true, form: { name: 'auth.register.start', params: {} } },
        ],
      };
    case 'auth.register.start':
      return {
        // Sans titre de contenu : la barre dit « S'inscrire ».
        ...form(name, null, 'Continuer', identifierFields()),
        navigation_title: "S'inscrire",
        after_submit: [{ type: 'link', key: 'sign-in', label: 'Se connecter', prefix: 'Déjà un compte ?', form: { name: 'auth.login', params: {} } }],
      };
    case 'auth.password.forgot':
      return {
        ...form(name, 'Mot de passe oublié', 'Continuer', identifierFields()),
        navigation_title: 'Mot de passe oublié',
        after_submit: [{ type: 'link', key: 'sign-in', label: 'Se connecter', form: { name: 'auth.login', params: {} } }],
      };
    case RESET_PASSWORD:
      return {
        ...form(name, 'Nouveau mot de passe', 'Enregistrer', [field({ name: 'password', type: 'password' }), field({ name: 'password_confirmation', type: 'password' })]),
        navigation_title: 'Mot de passe oublié',
      };
    case 'auth.code': {
      // Contrat 2026-11-28-panneau-et-profil, point 2 : sans libellé, sans bouton ; titre et sous-titre selon le défi ;
      // pas de titre de panneau (le code garde celui de la page qui l'a envoyé).
      const subtitle = DESTINATIONS[params.challenge ?? ''] ?? null;

      return {
        ...form('auth.code', subtitle === null ? null : "Confirmez qu'il s'agit bien de vous", 'Valider', [field({ name: 'code', type: 'code', label_hidden: true })]),
        subtitle,
        navigation_title: null,
        submit: { label: 'Valider', hidden: true },
        after_submit: subtitle === null ? [] : codeActions(params.challenge ?? ''),
      };
    }
    case NEW_PASSWORD:
      return {
        ...form(name, 'Choisissez un mot de passe', 'Continuer', [field({ name: 'password', type: 'password' }), field({ name: 'password_confirmation', type: 'password' })]),
        navigation_title: "S'inscrire",
      };
    case 'auth.register':
      return {
        navigation_title: "S'inscrire",
        ...form('auth.register', 'Créer votre compte', 'Créer mon compte', [
          field({ name: 'first_name', type: 'text' }),
          field({ name: 'last_name', type: 'text' }),
          params.channel === 'email' ? field({ name: 'phone', type: 'phone', default: { country: 'CM', number: null }, options: COUNTRIES }) : field({ name: 'email', type: 'email' }),
        ]),
      };
    default:
      throw new Error(`formulaire inattendu : ${name}`);
  }
}

function served(name: string, _record?: string, params: Record<string, string> = {}) {
  return Promise.resolve(definition(name, params));
}

const mockGetForm = jest.fn(served);
jest.mock('@/features/form/services/FormService', () => ({
  formService: { get: (...args: [string, string | undefined, Record<string, string> | undefined]) => mockGetForm(...args) },
}));

const byEmail: Challenge = { challenge: 'c-email', channel: 'email', destination: 'a•••@example.com' };
const bySms: Challenge = { challenge: 'c-sms', channel: 'sms', destination: '+41 ••• 67' };

const user = {
  id: 1,
  first_name: 'Ada',
  last_name: 'Lovelace',
  email: 'ada@example.com',
  email_masked: 'a•••@example.com',
  phone: '+41791234567',
  phone_country: 'CH',
  phone_masked: '+41 ••• 67',
} as User;

async function show() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  await render(
    <QueryClientProvider client={client}>
      <I18nContext.Provider value={TEST_I18N}>
        <AuthSheetHost />
      </I18nContext.Provider>
    </QueryClientProvider>,
  );
  await act(async () => openAuthSheet());
}

/** Laisse passer les lectures du stockage et les chargements des formulaires. */
async function settle() {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

async function typeCode(code = '123456') {
  await screen.findByTestId('field-code');
  await fireEvent.changeText(screen.getByTestId('field-code'), code);
  await settle();
}

/** Appuie sur un contrôle, puis laisse charger la suite. */
async function press(testID: string) {
  await fireEvent.press(await screen.findByTestId(testID));
  await settle();
}

/** L'alignement vertical du contenu du panneau (`justifyContent`). */
function contentAlignment(): unknown {
  return StyleSheet.flatten(screen.getByTestId('auth-sheet-scroll-content').props.style).justifyContent;
}

function heading() {
  return screen.getByTestId('auth-sheet-heading');
}

/** Saisit un e-mail sur la page de départ affichée et l'envoie. */
async function submitEmail(email = 'ada@example.com', password?: string) {
  await fireEvent.changeText(await screen.findByTestId('field-email'), email);
  if (password !== undefined) {
    await fireEvent.changeText(screen.getByTestId('field-password'), password);
  }
  await fireEvent.press(screen.getByTestId('form-submit'));
  await settle();
}

/** Le nouveau mot de passe (inscription ou mot de passe oublié), confirmé, envoyé. */
async function choosePassword(password = 'secret') {
  await fireEvent.changeText(await screen.findByTestId('field-password'), password);
  await fireEvent.changeText(screen.getByTestId('field-password_confirmation'), password);
  await fireEvent.press(screen.getByTestId('form-submit'));
  await settle();
}

describe('le panneau de connexion', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockGetForm.mockImplementation(served);
    mockStore.clear();
    hideToast();
    closeAuthSheet();
  });

  it('s’ouvre à sa taille maximale sur « Se connecter » : identifiant, mot de passe, liens servis ; la croix le ferme', async () => {
    await show();
    await settle();

    // Le titre servi (`navigation_title`), sans retour ; pas de titre de formulaire.
    expect(mockGetForm).toHaveBeenCalledWith('auth.login', undefined, {});
    expect(heading()).toHaveTextContent('Se connecter');
    expect(screen.queryByTestId('auth-sheet-back')).toBeNull();
    expect(screen.queryByTestId('form-title')).toBeNull();
    expect(screen.getByTestId('field-password')).toBeTruthy();
    // `submit.inline` : le bouton dans le contenu, sous les champs ; pas de barre fixe.
    expect(within(screen.getByTestId('auth-sheet-scroll')).getByTestId('form-submit')).toBeTruthy();
    expect(screen.queryByTestId('fixed-footer')).toBeNull();
    // Sans mémoire de l'appareil : le logo au-dessus du formulaire, le contenu centré.
    expect(screen.getByTestId('auth-logo')).toBeTruthy();
    expect(contentAlignment()).toBe('center');
    // Taille maximale : pas la taille du contenu (`flex: 1`).
    expect(screen.getByTestId('auth-sheet')).toHaveStyle({ flex: 1 });
    // Les actions servies ; « S'inscrire », un bouton détaché (décision 2026-11-30-action-espacee).
    expect(screen.getByTestId('form-action-forgot-password')).toHaveTextContent('Mot de passe oublié ?');
    expect(screen.getByTestId('form-action-sign-up')).toHaveStyle({ borderWidth: 1 });
    expect(StyleSheet.flatten(screen.getByTestId('form-action-forgot-password-item').props.style)?.marginTop).toBeFalsy();
    expect(StyleSheet.flatten(screen.getByTestId('form-action-sign-up-item').props.style)?.marginTop).toBeGreaterThan(0);

    await fireEvent.press(screen.getByTestId('auth-sheet-close'));
    expect(isAuthSheetOpen()).toBe(false);
    expect(screen.queryByTestId('auth-sheet')).toBeNull();
  });

  it('identifiant et mot de passe, puis le code : connecté, mémorisé, le panneau fermé, l’accueil', async () => {
    jest.mocked(loginService.login).mockResolvedValue(byEmail);
    jest.mocked(verificationService.verify).mockResolvedValue({ kind: 'session', session: { user, token: 't' } });
    await show();

    await submitEmail('ada@example.com', 'secret');

    // Le bon mot de passe envoie un code : la page du code, titrée « Se connecter », en haut, la flèche vers « Se connecter ».
    expect(loginService.login).toHaveBeenCalledWith({ channel: 'email', email: 'ada@example.com', password: 'secret' });
    expect(mockGetForm).toHaveBeenLastCalledWith('auth.code', undefined, { challenge: 'c-email' });
    expect(heading()).toHaveTextContent('Se connecter');
    expect(screen.getByTestId('auth-sheet-back')).toBeTruthy();
    expect(contentAlignment()).toBe('flex-start');
    expect(mockSignIn).not.toHaveBeenCalled();

    // Le code validé connecte, sans autre étape.
    await typeCode();
    expect(verificationService.verify).toHaveBeenCalledWith(byEmail, '123456', 'iPhone');
    expect(sessionService.open).not.toHaveBeenCalled();
    expect(mockSignIn).toHaveBeenCalledWith({ user, token: 't' });
    expect(isAuthSheetOpen()).toBe(false);
    expect(router.dismissTo).toHaveBeenCalledWith('/');
    await expect(readLastSignIn()).resolves.toMatchObject({ channel: 'email', email: 'ada@example.com', first_name: 'Ada', last_name: 'Lovelace' });
  });

  it('identifiant ou mot de passe incorrect (422 sur `password`) : l’erreur sous le champ, pas de code, toujours « Se connecter »', async () => {
    jest.mocked(loginService.login).mockRejectedValue(new ApiError(422, 'Refusé.', { password: ['Identifiant ou mot de passe incorrect.'] }));
    await show();

    await submitEmail('ada@example.com', 'faux');

    expect(screen.getByTestId('password-error')).toHaveTextContent('Identifiant ou mot de passe incorrect.');
    expect(screen.getByTestId('form-auth.login')).toBeTruthy();
    expect(heading()).toHaveTextContent('Se connecter');
    expect(screen.queryByTestId('auth-code')).toBeNull();
    expect(mockGetForm).not.toHaveBeenCalledWith('auth.code', expect.anything(), expect.anything());
    expect(mockSignIn).not.toHaveBeenCalled();
    expect(isAuthSheetOpen()).toBe(true);
  });

  it('compte en attente de suppression : le code (titre « Se connecter », en haut), puis la proposition de le récupérer', async () => {
    jest.mocked(loginService.login).mockResolvedValue(byEmail);
    jest.mocked(verificationService.verify).mockResolvedValue({ kind: 'restore', challenge: 'c-email', deletionDate: '20 décembre 2026' });
    await show();

    await submitEmail('ada@example.com', 'secret');

    // Le formulaire générique du code, demandé pour ce défi : titre et sous-titre servis ; ni bouton d'envoi ni barre fixe.
    expect(mockGetForm).toHaveBeenLastCalledWith('auth.code', undefined, { challenge: 'c-email' });
    expect(screen.getByTestId('form-title')).toHaveTextContent("Confirmez qu'il s'agit bien de vous");
    expect(screen.getByTestId('form-subtitle')).toHaveTextContent('Nous avons envoyé un code à a•••@example.com.');
    expect(screen.queryByTestId('form-submit')).toBeNull();
    expect(screen.queryByTestId('fixed-footer')).toBeNull();
    // Le titre et la flèche de « Se connecter » ; en haut du panneau.
    expect(heading()).toHaveTextContent('Se connecter');
    expect(screen.getByTestId('auth-sheet-back')).toBeTruthy();
    expect(contentAlignment()).toBe('flex-start');

    // Cinq chiffres : rien ; le sixième envoie le code, sans toucher de bouton.
    await typeCode('12345');
    expect(verificationService.verify).not.toHaveBeenCalled();
    await typeCode('123456');
    expect(verificationService.verify).toHaveBeenCalledWith(byEmail, '123456', 'iPhone');

    expect(screen.getByTestId('restore-account')).toBeTruthy();
    expect(heading()).toHaveTextContent('Se connecter');
    expect(screen.queryByTestId('auth-sheet-back')).toBeNull();
    expect(mockSignIn).not.toHaveBeenCalled();
  });

  it('avec mémoire : « Bon retour, Prénom Nom », l’identifiant masqué, la note ; « Se connecter » envoie le code, la flèche revient', async () => {
    await saveLastSignIn(user, 'email');
    jest.mocked(loginService.loginByCode).mockResolvedValue(byEmail);
    await show();
    await settle();

    expect(screen.getByTestId('auth-welcome-title')).toHaveTextContent('Bon retour, Ada Lovelace');
    expect(screen.getByTestId('auth-welcome-identifier')).toHaveTextContent('a•••@example.com');
    expect(screen.getByTestId('auth-welcome-note')).toHaveTextContent('Nous allons vous envoyer un code par e-mail pour vous connecter.');
    expect(screen.queryByTestId('form-auth.login')).toBeNull();
    // Le logo, comme sans mémoire ; le titre « Se connecter » (décision 2026-11-30-titre-bon-retour) ; centré.
    expect(screen.getByTestId('auth-logo')).toBeTruthy();
    expect(heading()).toHaveTextContent('Se connecter');
    expect(contentAlignment()).toBe('center');
    for (const id of ['auth-welcome-title', 'auth-welcome-identifier', 'auth-welcome-note']) {
      expect(screen.getByTestId(id)).toHaveStyle({ textAlign: 'center' });
    }

    await press('auth-welcome-sign-in');

    expect(loginService.loginByCode).toHaveBeenCalledWith({ channel: 'email', email: 'ada@example.com' });
    expect(loginService.login).not.toHaveBeenCalled();
    expect(screen.getByTestId('form-subtitle')).toHaveTextContent('Nous avons envoyé un code à a•••@example.com.');
    expect(heading()).toHaveTextContent('Se connecter');
    expect(contentAlignment()).toBe('flex-start');

    // La flèche revient à « Bon retour », et disparaît.
    await fireEvent.press(screen.getByTestId('auth-sheet-back'));
    expect(screen.getByTestId('auth-welcome')).toBeTruthy();
    expect(screen.queryByTestId('auth-sheet-back')).toBeNull();
  });

  it('« Essayez autrement » depuis le code de « Bon retour » : « Se connecter », vide (décision 2026-11-30-connexion-et-inscription-separees)', async () => {
    await saveLastSignIn(user, 'phone');
    jest.mocked(loginService.loginByCode).mockResolvedValue(bySms);
    await show();
    await settle();

    await press('auth-welcome-sign-in');
    expect(screen.getByTestId('auth-code')).toBeTruthy();
    await press('form-action-another-way');

    expect(screen.queryByTestId('auth-welcome')).toBeNull();
    expect(screen.getByTestId('form-auth.login')).toBeTruthy();
    expect(screen.getByTestId('field-email')).toHaveDisplayValue('');
    expect(screen.getByTestId('field-password')).toHaveDisplayValue('');
  });

  it('« Bon retour » : le code connecte directement, sans mot de passe', async () => {
    await saveLastSignIn(user, 'phone');
    jest.mocked(loginService.loginByCode).mockResolvedValue(bySms);
    jest.mocked(verificationService.verify).mockResolvedValue({ kind: 'session', session: { user, token: 't' } });
    await show();
    await settle();

    await press('auth-welcome-sign-in');
    expect(loginService.loginByCode).toHaveBeenCalledWith({ channel: 'phone', phone: '+41791234567', phone_country: 'CH' });
    await typeCode();

    expect(verificationService.verify).toHaveBeenCalledWith(bySms, '123456', 'iPhone');
    expect(sessionService.open).not.toHaveBeenCalled();
    expect(mockGetForm).not.toHaveBeenCalledWith(NEW_PASSWORD, expect.anything(), expect.anything());
    expect(mockSignIn).toHaveBeenCalledWith({ user, token: 't' });
    expect(isAuthSheetOpen()).toBe(false);
    expect(router.dismissTo).toHaveBeenCalledWith('/');
    await expect(readLastSignIn()).resolves.toMatchObject({ channel: 'phone', phone: '+41791234567' });
  });

  it('avec mémoire par SMS : la note du SMS', async () => {
    await saveLastSignIn(user, 'phone');
    await show();
    await settle();

    expect(screen.getByTestId('auth-welcome-identifier')).toHaveTextContent('+41 ••• 67');
    expect(screen.getByTestId('auth-welcome-note')).toHaveTextContent('Nous allons vous envoyer un code par SMS pour vous connecter.');
  });

  it('« Ce n’est pas vous ? » montre « Se connecter » et garde la mémoire de l’appareil, l’indicatif mémorisé par défaut', async () => {
    await saveLastSignIn(user, 'email');
    jest.mocked(loginService.login).mockResolvedValue(bySms);
    await show();
    await settle();

    await press('auth-not-you');

    // L'appareil garde la mémoire : seule une connexion réussie avec un autre compte la remplace.
    await expect(readLastSignIn()).resolves.toMatchObject({ channel: 'email', email: user.email });
    expect(screen.getByTestId('form-auth.login')).toBeTruthy();
    expect(heading()).toHaveTextContent('Se connecter');
    // Le panneau l'oublie : le logo, comme sans mémoire.
    expect(screen.getByTestId('auth-logo')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('field-channel-option-phone'));
    await fireEvent.changeText(screen.getByTestId('field-phone'), '791234567');
    await fireEvent.changeText(screen.getByTestId('field-password'), 'secret');
    await fireEvent.press(screen.getByTestId('form-submit'));
    await settle();

    expect(loginService.login).toHaveBeenCalledWith(expect.objectContaining({ channel: 'phone', phone: '791234567', phone_country: 'CH', password: 'secret' }));
  });

  it('« Ce n’est pas vous ? », puis le panneau refermé et rouvert : « Bon retour » revient', async () => {
    await saveLastSignIn(user, 'email');
    await show();
    await settle();

    await press('auth-not-you');
    expect(screen.getByTestId('form-auth.login')).toBeTruthy();

    await fireEvent.press(screen.getByTestId('auth-sheet-close'));
    await act(async () => openAuthSheet());
    await settle();

    expect(screen.getByTestId('auth-welcome-title')).toBeTruthy();
  });

  it('« S’inscrire » : identifiant, code, mot de passe, informations (?channel du défi), puis connecté et mémorisé', async () => {
    jest.mocked(loginService.registerStart).mockResolvedValue(bySms);
    jest.mocked(verificationService.verify).mockResolvedValue({ kind: 'password', challenge: 'c-sms', mode: 'register' });
    jest.mocked(sessionService.open).mockResolvedValue({ kind: 'register', challenge: 'c-sms' });
    jest.mocked(registerService.register).mockResolvedValue({ user: { ...user, email: null, email_masked: null }, token: 'u' });
    await show();

    await press('form-action-sign-up');
    // « S'inscrire » : le titre servi, le logo, centré ; la flèche revient à « Se connecter ».
    expect(mockGetForm).toHaveBeenLastCalledWith('auth.register.start', undefined, {});
    expect(heading()).toHaveTextContent("S'inscrire");
    expect(screen.getByTestId('auth-logo')).toBeTruthy();
    expect(screen.getByTestId('auth-sheet-back')).toBeTruthy();
    expect(contentAlignment()).toBe('center');
    expect(screen.queryByTestId('field-password')).toBeNull();

    await fireEvent.press(screen.getByTestId('field-channel-option-phone'));
    await fireEvent.changeText(screen.getByTestId('field-phone'), '791234567');
    await fireEvent.press(screen.getByTestId('form-submit'));
    await settle();
    expect(loginService.registerStart).toHaveBeenCalledWith(expect.objectContaining({ channel: 'phone', phone: '791234567' }));

    // Le code garde le titre de « S'inscrire », en haut.
    expect(heading()).toHaveTextContent("S'inscrire");
    expect(contentAlignment()).toBe('flex-start');
    await typeCode();

    // Le mot de passe à choisir, au même défi, en haut.
    expect(mockGetForm).toHaveBeenLastCalledWith(NEW_PASSWORD, undefined, { challenge: 'c-sms' });
    expect(await screen.findByText('Choisissez un mot de passe')).toBeTruthy();
    expect(heading()).toHaveTextContent("S'inscrire");
    expect(contentAlignment()).toBe('flex-start');
    await choosePassword();
    expect(sessionService.open).toHaveBeenCalledWith('c-sms', { password: 'secret', password_confirmation: 'secret' }, 'iPhone');

    // Identifié par téléphone : l'inscription demande l'e-mail, facultatif.
    expect(mockGetForm).toHaveBeenLastCalledWith('auth.register', undefined, { channel: 'phone' });
    expect(await screen.findByText('Créer votre compte')).toBeTruthy();
    expect(heading()).toHaveTextContent("S'inscrire");
    expect(contentAlignment()).toBe('flex-start');
    await fireEvent.changeText(screen.getByTestId('field-first_name'), 'Ada');
    await fireEvent.changeText(screen.getByTestId('field-last_name'), 'Lovelace');
    await fireEvent.press(screen.getByTestId('form-submit'));
    await settle();

    expect(registerService.register).toHaveBeenCalledWith('c-sms', { first_name: 'Ada', last_name: 'Lovelace', email: '' }, 'iPhone');
    expect(mockSignIn).toHaveBeenCalledWith(expect.objectContaining({ token: 'u' }));
    expect(isAuthSheetOpen()).toBe(false);
    expect(router.dismissTo).toHaveBeenCalledWith('/');
    await expect(readLastSignIn()).resolves.toMatchObject({ channel: 'phone', phone: '+41791234567' });
  });

  it('à l’inscription, la flèche revient au nouveau mot de passe, renvoyé avec le même défi (décision 2026-11-30-inscription-retour-au-mot-de-passe)', async () => {
    jest.mocked(loginService.registerStart).mockResolvedValue(byEmail);
    jest.mocked(verificationService.verify).mockResolvedValue({ kind: 'password', challenge: 'c-email', mode: 'register' });
    jest.mocked(sessionService.open).mockResolvedValue({ kind: 'register', challenge: 'c-email' });
    await show();

    await press('form-action-sign-up');
    await submitEmail();
    await typeCode();
    await choosePassword();
    expect(await screen.findByTestId('field-first_name')).toBeTruthy();

    await press('auth-sheet-back');
    expect(await screen.findByTestId('field-password_confirmation')).toBeTruthy();
    expect(screen.queryByTestId('field-first_name')).toBeNull();

    await choosePassword('autre-secret');
    expect(sessionService.open).toHaveBeenLastCalledWith('c-email', expect.objectContaining({ password: 'autre-secret' }), 'iPhone');
    expect(await screen.findByTestId('field-first_name')).toBeTruthy();
  });

  it('inscription par e-mail : le téléphone facultatif prend l’indicatif mémorisé, pas celui servi', async () => {
    await saveLastSignIn(user, 'email');
    jest.mocked(loginService.registerStart).mockResolvedValue(byEmail);
    jest.mocked(verificationService.verify).mockResolvedValue({ kind: 'password', challenge: 'c-email', mode: 'register' });
    jest.mocked(sessionService.open).mockResolvedValue({ kind: 'register', challenge: 'c-email' });
    jest.mocked(registerService.register).mockResolvedValue({ user, token: 'u' });
    await show();
    await settle();

    await press('auth-not-you');
    await press('form-action-sign-up');
    await submitEmail();
    await typeCode();
    await choosePassword();

    expect(mockGetForm).toHaveBeenLastCalledWith('auth.register', undefined, { channel: 'email' });
    await fireEvent.changeText(await screen.findByTestId('field-first_name'), 'Ada');
    await fireEvent.changeText(screen.getByTestId('field-last_name'), 'Lovelace');
    await fireEvent.press(screen.getByTestId('form-submit'));
    await settle();

    expect(registerService.register).toHaveBeenCalledWith('c-email', expect.objectContaining({ phone_country: 'CH' }), 'iPhone');
  });

  it('inscription d’un compte sans mot de passe (create) : il en choisit un, confirmé, puis connecté', async () => {
    jest.mocked(loginService.registerStart).mockResolvedValue(byEmail);
    jest.mocked(verificationService.verify).mockResolvedValue({ kind: 'password', challenge: 'c-email', mode: 'create' });
    jest.mocked(sessionService.open).mockResolvedValue({ kind: 'session', session: { user, token: 't' } });
    await show();

    await press('form-action-sign-up');
    await submitEmail();
    await typeCode();

    expect(await screen.findByText('Choisissez un mot de passe')).toBeTruthy();
    await choosePassword();

    expect(sessionService.open).toHaveBeenCalledWith('c-email', { password: 'secret', password_confirmation: 'secret' }, 'iPhone');
    expect(registerService.register).not.toHaveBeenCalled();
    expect(mockSignIn).toHaveBeenCalledWith({ user, token: 't' });
    expect(isAuthSheetOpen()).toBe(false);
  });

  it('inscription d’un identifiant qui a déjà un compte : le message, puis « Se connecter », pré-rempli', async () => {
    jest.mocked(loginService.registerStart).mockResolvedValue(byEmail);
    jest.mocked(verificationService.verify).mockResolvedValue({ kind: 'exists' });
    await show();

    await press('form-action-sign-up');
    await submitEmail();
    await typeCode();

    expect(currentToast()?.message).toBe(TEST_I18N.t('auth.accountExists'));
    expect(screen.getByTestId('form-auth.login')).toBeTruthy();
    expect(heading()).toHaveTextContent('Se connecter');
    expect(screen.getByTestId('field-email')).toHaveDisplayValue('ada@example.com');
    expect(screen.getByTestId('field-password')).toHaveDisplayValue('');
    expect(sessionService.open).not.toHaveBeenCalled();
    expect(mockSignIn).not.toHaveBeenCalled();
  });

  it('« Mot de passe oublié » : identifiant, code, nouveau mot de passe, le message, puis « Se connecter », pré-rempli', async () => {
    jest.mocked(loginService.forgotPassword).mockResolvedValue(byEmail);
    jest.mocked(verificationService.verify).mockResolvedValue({ kind: 'password', challenge: 'c-email', mode: null });
    jest.mocked(loginService.resetPassword).mockResolvedValue(undefined);
    await show();

    await press('form-action-forgot-password');
    // Le titre servi, la flèche vers « Se connecter », sans logo, centré.
    expect(mockGetForm).toHaveBeenLastCalledWith('auth.password.forgot', undefined, {});
    expect(heading()).toHaveTextContent('Mot de passe oublié');
    expect(screen.getByTestId('auth-sheet-back')).toBeTruthy();
    expect(screen.queryByTestId('auth-logo')).toBeNull();
    expect(contentAlignment()).toBe('center');

    await submitEmail();
    expect(loginService.forgotPassword).toHaveBeenCalledWith({ channel: 'email', email: 'ada@example.com' });
    // Le code garde le titre de « Mot de passe oublié », en haut.
    expect(heading()).toHaveTextContent('Mot de passe oublié');
    expect(contentAlignment()).toBe('flex-start');
    await typeCode();

    // Le nouveau mot de passe, au même défi, en haut ; pas l'étape de l'inscription.
    expect(mockGetForm).toHaveBeenLastCalledWith(RESET_PASSWORD, undefined, { challenge: 'c-email' });
    expect(await screen.findByText('Nouveau mot de passe')).toBeTruthy();
    expect(heading()).toHaveTextContent('Mot de passe oublié');
    expect(contentAlignment()).toBe('flex-start');
    await choosePassword('renouvele');

    expect(loginService.resetPassword).toHaveBeenCalledWith('c-email', { password: 'renouvele', password_confirmation: 'renouvele' });
    expect(sessionService.open).not.toHaveBeenCalled();
    // Plus de connexion automatique : « Se connecter », pré-rempli, avec le message.
    expect(mockSignIn).not.toHaveBeenCalled();
    expect(currentToast()?.message).toBe(TEST_I18N.t('auth.passwordChanged'));
    expect(screen.getByTestId('form-auth.login')).toBeTruthy();
    expect(screen.getByTestId('field-email')).toHaveDisplayValue('ada@example.com');
    expect(screen.getByTestId('field-password')).toHaveDisplayValue('');
  });

  it('l’identifiant tapé sur « Se connecter » passe à « S’inscrire » et à « Mot de passe oublié », jamais le mot de passe', async () => {
    await show();

    // Tapé, pas envoyé : les liens reçoivent ce qui est saisi à cet instant.
    await fireEvent.changeText(await screen.findByTestId('field-email'), 'ada@example.com');
    await fireEvent.changeText(screen.getByTestId('field-password'), 'secret');
    await press('form-action-sign-up');
    expect(heading()).toHaveTextContent("S'inscrire");
    expect(screen.getByTestId('field-email')).toHaveDisplayValue('ada@example.com');
    expect(screen.queryByTestId('field-password')).toBeNull();

    // Retapé sur « S'inscrire », puis « Déjà un compte ? Se connecter » : le nouvel identifiant, le mot de passe vide.
    await fireEvent.changeText(screen.getByTestId('field-email'), 'eve@example.com');
    await press('form-action-sign-in');
    expect(heading()).toHaveTextContent('Se connecter');
    expect(screen.getByTestId('field-email')).toHaveDisplayValue('eve@example.com');
    expect(screen.getByTestId('field-password')).toHaveDisplayValue('');

    await fireEvent.changeText(screen.getByTestId('field-password'), 'secret');
    await press('form-action-forgot-password');
    expect(heading()).toHaveTextContent('Mot de passe oublié');
    expect(screen.getByTestId('field-email')).toHaveDisplayValue('eve@example.com');
    expect(screen.queryByTestId('field-password')).toBeNull();

    // « Se connecter », sous « Mot de passe oublié » : retour à la connexion, avec l'identifiant.
    await press('form-action-sign-in');
    expect(heading()).toHaveTextContent('Se connecter');
    expect(screen.getByTestId('field-email')).toHaveDisplayValue('eve@example.com');
    await press('form-action-forgot-password');

    // Le mot de passe ne part pas non plus avec l'identifiant envoyé.
    jest.mocked(loginService.forgotPassword).mockResolvedValue(byEmail);
    await fireEvent.press(screen.getByTestId('form-submit'));
    await settle();
    expect(loginService.forgotPassword).toHaveBeenCalledWith({ channel: 'email', email: 'eve@example.com' });
  });

  it('les liens passent d’une page à l’autre avec l’identifiant saisi, jamais le mot de passe', async () => {
    // Le code de « Se connecter », puis la flèche ramène « Se connecter » avec l'identifiant, sans le mot de passe.
    jest.mocked(loginService.login).mockResolvedValue(byEmail);
    await show();

    await submitEmail('ada@example.com', 'secret');
    await press('auth-sheet-back');
    expect(screen.getByTestId('field-email')).toHaveDisplayValue('ada@example.com');
    expect(screen.getByTestId('field-password')).toHaveDisplayValue('');

    await press('form-action-sign-up');
    expect(heading()).toHaveTextContent("S'inscrire");
    expect(screen.getByTestId('field-email')).toHaveDisplayValue('ada@example.com');

    // « Déjà un compte ? Se connecter ».
    await press('form-action-sign-in');
    expect(heading()).toHaveTextContent('Se connecter');
    expect(screen.getByTestId('field-email')).toHaveDisplayValue('ada@example.com');
    expect(screen.getByTestId('field-password')).toHaveDisplayValue('');

    await press('form-action-forgot-password');
    expect(heading()).toHaveTextContent('Mot de passe oublié');
    expect(screen.getByTestId('field-email')).toHaveDisplayValue('ada@example.com');

    // La flèche revient à « Se connecter », toujours pré-rempli.
    await press('auth-sheet-back');
    expect(heading()).toHaveTextContent('Se connecter');
    expect(screen.getByTestId('field-email')).toHaveDisplayValue('ada@example.com');
    expect(screen.queryByTestId('auth-sheet-back')).toBeNull();
  });

  it('« Essayez autrement » revient à « S’inscrire », vide (décision 2026-11-30-essayer-une-autre-methode)', async () => {
    jest.mocked(loginService.registerStart).mockResolvedValue(byEmail);
    await show();

    await press('form-action-sign-up');
    await submitEmail('ada@example.com');
    expect(screen.getByTestId('auth-code')).toBeTruthy();

    await press('form-action-another-way');
    expect(screen.queryByTestId('auth-code')).toBeNull();
    expect(heading()).toHaveTextContent("S'inscrire");
    expect(screen.getByTestId('form-auth.register.start')).toBeTruthy();
    expect(screen.getByTestId('field-email')).toHaveDisplayValue('');
  });

  it('« Essayez autrement » revient à « Mot de passe oublié », vide', async () => {
    jest.mocked(loginService.forgotPassword).mockResolvedValue(byEmail);
    await show();

    await press('form-action-forgot-password');
    await submitEmail('ada@example.com');
    expect(screen.getByTestId('auth-code')).toBeTruthy();

    await press('form-action-another-way');
    expect(screen.queryByTestId('auth-code')).toBeNull();
    expect(heading()).toHaveTextContent('Mot de passe oublié');
    expect(screen.getByTestId('form-auth.password.forgot')).toBeTruthy();
    expect(screen.getByTestId('field-email')).toHaveDisplayValue('');
  });

  it('défi expiré au mot de passe de l’inscription (erreur sur `code`) : le message dans le bandeau, retour à « Se connecter »', async () => {
    jest.mocked(loginService.registerStart).mockResolvedValue(byEmail);
    jest.mocked(verificationService.verify).mockResolvedValue({ kind: 'password', challenge: 'c-email', mode: 'register' });
    jest.mocked(sessionService.open).mockRejectedValue(new ApiError(422, 'Code expiré.', { code: ['Ce code a expiré, demandez-en un nouveau.'] }));
    await show();

    await press('form-action-sign-up');
    await submitEmail('eve@example.com');
    await typeCode();
    await choosePassword();

    expect(currentToast()?.message).toBe('Ce code a expiré, demandez-en un nouveau.');
    expect(screen.getByTestId('form-auth.login')).toBeTruthy();
    expect(heading()).toHaveTextContent('Se connecter');
    expect(mockSignIn).not.toHaveBeenCalled();
  });

  it('défi expiré au nouveau mot de passe d’un mot de passe oublié : le message dans le bandeau, retour à « Se connecter »', async () => {
    jest.mocked(loginService.forgotPassword).mockResolvedValue(byEmail);
    jest.mocked(verificationService.verify).mockResolvedValue({ kind: 'password', challenge: 'c-email', mode: null });
    jest.mocked(loginService.resetPassword).mockRejectedValue(new ApiError(422, 'Code expiré.', { code: ['Ce code a expiré, demandez-en un nouveau.'] }));
    await show();

    await press('form-action-forgot-password');
    await submitEmail();
    await typeCode();
    await choosePassword();

    expect(currentToast()?.message).toBe('Ce code a expiré, demandez-en un nouveau.');
    expect(screen.getByTestId('form-auth.login')).toBeTruthy();
  });

  it('le titre du panneau est celui servi avec le formulaire de chaque page (`navigation_title`) ; le code garde celui de la page qui l’a envoyé', async () => {
    jest.mocked(loginService.registerStart).mockResolvedValue(byEmail);
    jest.mocked(verificationService.verify).mockResolvedValue({ kind: 'password', challenge: 'c-email', mode: 'register' });
    jest.mocked(sessionService.open).mockResolvedValue({ kind: 'register', challenge: 'c-email' });
    mockGetForm.mockImplementation(async (name: string, _record?: string, params: Record<string, string> = {}) => ({
      ...definition(name, params),
      navigation_title: name === 'auth.code' ? null : `Servi : ${name}`,
    }));
    await show();
    await settle();

    expect(heading()).toHaveTextContent('Servi : auth.login');
    await press('form-action-sign-up');
    expect(heading()).toHaveTextContent('Servi : auth.register.start');
    await submitEmail();
    // Le code garde le titre de la page qui l'a envoyé (décision 2026-11-30-code-garde-le-titre-de-connexion).
    expect(heading()).toHaveTextContent('Servi : auth.register.start');
    await typeCode();
    expect(heading()).toHaveTextContent(`Servi : ${NEW_PASSWORD}`);
    await choosePassword();
    expect(heading()).toHaveTextContent('Servi : auth.register');
  });

  it('« Envoyer un nouveau code » : le renvoi, le message dans le bandeau', async () => {
    jest.mocked(loginService.forgotPassword).mockResolvedValue(byEmail);
    jest.mocked(profileFormService.submit).mockResolvedValue({ kind: 'none' });
    await show();

    await press('form-action-forgot-password');
    await submitEmail();

    expect(screen.getByTestId('auth-code')).toHaveTextContent(/Vous ne l'avez pas reçu \?/);
    await press('form-action-resend');

    // La route servie, avec le corps servi ; le message servi dans le bandeau (`stay`).
    expect(profileFormService.submit).toHaveBeenCalledWith(
      { method: 'POST', endpoint: '/v1/auth/codes/resend', success: { action: 'stay', message: 'Nouveau code envoyé.' } },
      { challenge: 'c-email' },
    );
    expect(currentToast()?.message).toBe('Nouveau code envoyé.');
  });
});
