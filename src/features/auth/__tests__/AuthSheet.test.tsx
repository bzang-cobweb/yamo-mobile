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

// Se connecter ou s'inscrire dans un panneau : identifiant → code → mot de passe → inscription (contrat
// 2026-11-28-connexion-panneau, décision 2026-11-28-app-connexion-panneau). L'API est simulée ; les formulaires sont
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
jest.mock('../services/LoginService', () => ({ loginService: { login: jest.fn() } }));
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
const DESTINATIONS: Record<string, string> = { 'c-email': 'Nous avons envoyé un code à a•••@example.test.', 'c-sms': 'Nous avons envoyé un SMS au +41 ••• 67.' };

/**
 * L'action sous le code, comme le serveur la sert (décision 2026-11-28-actions-sous-formulaire) : « Envoyer un
 * nouveau code ».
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
  ];
}

/** Le formulaire d'un nouveau mot de passe. */
const NEW_PASSWORD = 'auth.session.new-password';

/** Les défis d'inscription du serveur simulé (pas de compte). */
const REGISTERING = ['c-sms'];

const COUNTRIES = [
  { value: 'CM', label: 'Cameroun', hint: '+237' },
  { value: 'CH', label: 'Suisse', hint: '+41' },
];

/** Les formulaires servis, d'après la section « API » du contrat. */
function definition(name: string, params: Record<string, string>): FormDefinition {
  switch (name) {
    case 'auth.login':
      // Le titre du panneau (décision 2026-11-30-titre-du-panneau-de-connexion).
      return {
        ...form('auth.login', "Se connecter ou s'inscrire", 'Continuer', [
          field({ name: 'channel', type: 'segmented', default: 'email', options: [{ value: 'email', label: 'E-mail' }, { value: 'phone', label: 'Téléphone' }] }),
          field({ name: 'email', type: 'email', visible_when: { field: 'channel', value: 'email' } }),
          field({ name: 'phone', type: 'phone', default: { country: 'CM', number: null }, options: COUNTRIES, visible_when: { field: 'channel', value: 'phone' } }),
        ]),
        navigation_title: "Se connecter ou s'inscrire",
      };
    case 'auth.code': {
      // Contrat 2026-11-28-panneau-et-profil, point 2 : sans libellé, sans bouton ; titre et sous-titre selon le défi ;
      // pas de titre de panneau (décision 2026-11-29-app-code-sans-titre-de-panneau).
      const subtitle = DESTINATIONS[params.challenge ?? ''] ?? null;

      return {
        ...form('auth.code', subtitle === null ? null : "Confirmez qu'il s'agit bien de vous", 'Valider', [field({ name: 'code', type: 'code', label_hidden: true })]),
        subtitle,
        navigation_title: null,
        submit: { label: 'Valider', hidden: true },
        after_submit: subtitle === null ? [] : codeActions(params.challenge ?? ''),
      };
    }
    case 'auth.session.password':
      // « Mot de passe oublié ? » servi sous le formulaire, au même défi.
      return {
        ...form(name, 'Votre mot de passe', 'Se connecter', [field({ name: 'password', type: 'password' })]),
        navigation_title: 'Se connecter',
        after_submit: params.challenge
          ? [{ type: 'link', key: 'forgot-password', label: 'Mot de passe oublié ?', form: { name: NEW_PASSWORD, params: { challenge: params.challenge, reset: 1 } } }]
          : [],
      };
    case NEW_PASSWORD:
      // Le drapeau `reset` dans un champ caché, d'après `?reset=` ; « S'inscrire » pour un défi d'inscription.
      return {
        ...form(name, 'Choisissez un mot de passe', 'Continuer', [
          field({ name: 'password', type: 'password' }),
          field({ name: 'password_confirmation', type: 'password' }),
          field({ name: 'reset', type: 'hidden', default: params.reset === '1' }),
        ]),
        navigation_title: REGISTERING.includes(params.challenge ?? '') ? "S'inscrire" : 'Se connecter',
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

const mockGetForm = jest.fn((name: string, _record?: string, params: Record<string, string> = {}) => Promise.resolve(definition(name, params)));
jest.mock('@/features/form/services/FormService', () => ({
  formService: { get: (...args: [string, string | undefined, Record<string, string> | undefined]) => mockGetForm(...args) },
}));

const byEmail: Challenge = { challenge: 'c-email', channel: 'email', destination: 'a•••@example.test' };
const bySms: Challenge = { challenge: 'c-sms', channel: 'sms', destination: '+41 ••• 67' };

const user = {
  id: 1,
  first_name: 'Awa',
  last_name: 'Diallo',
  email: 'awa@example.test',
  email_masked: 'a•••@example.test',
  phone: '+41790000067',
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

/** L'alignement vertical du contenu du panneau (`justifyContent`). */
function contentAlignment(): unknown {
  return StyleSheet.flatten(screen.getByTestId('auth-sheet-scroll-content').props.style).justifyContent;
}

describe('le panneau « Se connecter ou s’inscrire »', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockStore.clear();
    hideToast();
    closeAuthSheet();
  });

  it('s’ouvre à sa taille maximale, titré « Se connecter ou s’inscrire », comme le formulaire ; la croix le ferme', async () => {
    await show();
    await settle();

    // Le titre du panneau, sans retour (décision 2026-11-30-titre-du-panneau-de-connexion) ; le titre du formulaire, centré.
    expect(screen.getByTestId('auth-sheet-heading')).toHaveTextContent("Se connecter ou s'inscrire");
    expect(screen.queryByTestId('auth-sheet-back')).toBeNull();
    expect(screen.getByTestId('form-title')).toHaveTextContent("Se connecter ou s'inscrire");
    expect(screen.getByTestId('form-title')).toHaveStyle({ textAlign: 'center' });
    expect(screen.getByTestId('form-submit')).toHaveTextContent('Continuer');
    // `submit.inline` : le bouton dans le contenu, sous les champs ; pas de barre fixe.
    expect(within(screen.getByTestId('auth-sheet-scroll')).getByTestId('form-submit')).toBeTruthy();
    expect(screen.queryByTestId('fixed-footer')).toBeNull();
    // Sans mémoire de l'appareil : le logo au-dessus du formulaire.
    expect(screen.getByTestId('auth-logo')).toBeTruthy();
    // Taille maximale : pas la taille du contenu (`flex: 1`).
    expect(screen.getByTestId('auth-sheet')).toHaveStyle({ flex: 1 });
    // Le contenu centré verticalement : un parent du logo, sous le défilement, le centre.
    let parent = screen.getByTestId('auth-logo').parent;
    while (parent !== null && StyleSheet.flatten(parent.props.style)?.justifyContent !== 'center') {
      parent = parent.parent;
    }
    expect(parent).not.toBeNull();

    await fireEvent.press(screen.getByTestId('auth-sheet-close'));
    expect(isAuthSheetOpen()).toBe(false);
    expect(screen.queryByTestId('auth-sheet')).toBeNull();
  });

  it('sans mémoire : le formulaire, le code envoyé dès 6 chiffres, le mot de passe, connecté et mémorisé', async () => {
    jest.mocked(loginService.login).mockResolvedValue(byEmail);
    jest.mocked(verificationService.verify).mockResolvedValue({ kind: 'password', challenge: 'c-email', mode: 'sign-in' });
    jest.mocked(sessionService.open).mockResolvedValue({ kind: 'session', session: { user, token: 't' } });
    await show();

    await fireEvent.changeText(await screen.findByTestId('field-email'), 'awa@example.test');
    await fireEvent.press(screen.getByTestId('form-submit'));
    await settle();
    expect(loginService.login).toHaveBeenCalledWith({ channel: 'email', email: 'awa@example.test' });
    // Le formulaire générique du code, demandé pour ce défi : titre et sous-titre servis, centrés ; ni bouton d'envoi
    // ni barre fixe ; le panneau sans titre, la flèche de retour dans son en-tête.
    expect(mockGetForm).toHaveBeenLastCalledWith('auth.code', undefined, { challenge: 'c-email' });
    expect(screen.getByTestId('form-title')).toHaveTextContent("Confirmez qu'il s'agit bien de vous");
    expect(screen.getByTestId('form-subtitle')).toHaveTextContent('Nous avons envoyé un code à a•••@example.test.');
    expect(screen.getByTestId('form-subtitle')).toHaveStyle({ textAlign: 'center' });
    expect(screen.queryByTestId('auth-code-sent')).toBeNull();
    expect(screen.queryByTestId('form-submit')).toBeNull();
    expect(screen.queryByTestId('fixed-footer')).toBeNull();
    // Le panneau sans titre, le retour à gauche.
    expect(screen.queryByText('Code de confirmation')).toBeNull();
    expect(screen.getByTestId('auth-sheet-back')).toBeTruthy();
    // Seul « Envoyer un nouveau code » est servi sous le code (« Essayez autrement » mis de côté).
    expect(screen.getByTestId('form-action-resend')).toBeTruthy();
    expect(screen.queryByTestId('form-action-other-way')).toBeNull();
    expect(screen.queryByTestId('auth-code-back')).toBeNull();

    // Cinq chiffres : rien ; le sixième envoie le code, sans toucher le bouton.
    await typeCode('12345');
    expect(verificationService.verify).not.toHaveBeenCalled();
    await typeCode('123456');
    expect(verificationService.verify).toHaveBeenCalledWith(byEmail, '123456', 'iPhone');

    // Compte avec mot de passe : « Votre mot de passe », et « Mot de passe oublié ? » ; le panneau « Se connecter », sans retour.
    expect(await screen.findByText('Votre mot de passe')).toBeTruthy();
    expect(screen.getByTestId('auth-sheet-heading')).toHaveTextContent('Se connecter');
    expect(screen.queryByTestId('auth-sheet-back')).toBeNull();
    expect(mockGetForm).toHaveBeenLastCalledWith('auth.session.password', undefined, { challenge: 'c-email' });
    expect(screen.getByTestId('form-action-forgot-password')).toHaveTextContent('Mot de passe oublié ?');
    await fireEvent.changeText(screen.getByTestId('field-password'), 'secret');
    await fireEvent.press(screen.getByTestId('form-submit'));
    await settle();

    expect(sessionService.open).toHaveBeenCalledWith('c-email', { password: 'secret' }, 'iPhone');
    expect(mockSignIn).toHaveBeenCalledWith({ user, token: 't' });
    expect(isAuthSheetOpen()).toBe(false);
    // Toujours l'accueil après la connexion.
    expect(router.dismissTo).toHaveBeenCalledWith('/');
    await expect(readLastSignIn()).resolves.toMatchObject({ channel: 'email', email: 'awa@example.test', first_name: 'Awa', last_name: 'Diallo' });
  });

  it('défi expiré ou déjà servi (erreur sur `code`) : le message dans le bandeau, retour au formulaire', async () => {
    jest.mocked(loginService.login).mockResolvedValue(byEmail);
    jest.mocked(verificationService.verify).mockResolvedValue({ kind: 'password', challenge: 'c-email', mode: 'sign-in' });
    jest.mocked(sessionService.open).mockRejectedValue(new ApiError(422, 'Code expiré.', { code: ['Ce code a expiré, demandez-en un nouveau.'] }));
    await show();

    await fireEvent.changeText(await screen.findByTestId('field-email'), 'a@b.ch');
    await fireEvent.press(screen.getByTestId('form-submit'));
    await settle();
    await typeCode();
    await fireEvent.changeText(await screen.findByTestId('field-password'), 'secret');
    await fireEvent.press(screen.getByTestId('form-submit'));
    await settle();

    expect(currentToast()?.message).toBe('Ce code a expiré, demandez-en un nouveau.');
    expect(await screen.findByTestId('field-email')).toBeTruthy();
    expect(mockSignIn).not.toHaveBeenCalled();
  });

  it('« Mot de passe oublié ? » (servi) : le nouveau mot de passe à la place, `?challenge=…&reset=1`, la flèche revient ; envoyé avec reset des valeurs', async () => {
    jest.mocked(loginService.login).mockResolvedValue(byEmail);
    jest.mocked(verificationService.verify).mockResolvedValue({ kind: 'password', challenge: 'c-email', mode: 'sign-in' });
    jest.mocked(sessionService.open).mockResolvedValue({ kind: 'session', session: { user, token: 't' } });
    await show();

    await fireEvent.changeText(await screen.findByTestId('field-email'), 'ada@example.com');
    await fireEvent.press(screen.getByTestId('form-submit'));
    await settle();
    await typeCode();
    await fireEvent.press(await screen.findByTestId('form-action-forgot-password'));
    await settle();

    // Le formulaire ouvert par l'action, avec ses paramètres, à la place du mot de passe ; la flèche apparaît.
    expect(mockGetForm).toHaveBeenLastCalledWith(NEW_PASSWORD, undefined, { challenge: 'c-email', reset: '1' });
    expect(screen.getByText('Choisissez un mot de passe')).toBeTruthy();
    expect(screen.queryByTestId('form-action-forgot-password')).toBeNull();
    expect(screen.getByTestId('auth-sheet-heading')).toHaveTextContent('Se connecter');

    // La flèche revient au mot de passe, et disparaît.
    await fireEvent.press(screen.getByTestId('auth-sheet-back'));
    await settle();
    expect(screen.getByText('Votre mot de passe')).toBeTruthy();
    expect(screen.queryByTestId('auth-sheet-back')).toBeNull();

    await fireEvent.press(screen.getByTestId('form-action-forgot-password'));
    await settle();
    await fireEvent.changeText(screen.getByTestId('field-password'), 'renouvele');
    await fireEvent.changeText(screen.getByTestId('field-password_confirmation'), 'renouvele');
    await fireEvent.press(screen.getByTestId('form-submit'));
    await settle();

    // Le même envoi à `auth/session` ; `reset: true` vient du champ caché, pas de l'app.
    expect(sessionService.open).toHaveBeenCalledWith('c-email', { password: 'renouvele', password_confirmation: 'renouvele', reset: true }, 'iPhone');
    expect(mockSignIn).toHaveBeenCalled();
  });

  it('le titre du panneau est celui servi avec le formulaire de l’étape (`navigation_title`) ; le code garde celui de la connexion', async () => {
    jest.mocked(loginService.login).mockResolvedValue(byEmail);
    jest.mocked(verificationService.verify).mockResolvedValue({ kind: 'password', challenge: 'c-email', mode: 'sign-in' });
    mockGetForm.mockImplementation((name: string, _record?: string, params: Record<string, string> = {}) => {
      const served = definition(name, params);

      return Promise.resolve({ ...served, navigation_title: `Servi : ${name}` });
    });
    await show();
    await settle();

    expect(screen.getByTestId('auth-sheet-heading')).toHaveTextContent('Servi : auth.login');
    await fireEvent.changeText(screen.getByTestId('field-email'), 'ada@example.com');
    await fireEvent.press(screen.getByTestId('form-submit'));
    await settle();
    // Le code garde le titre de la connexion (décision 2026-11-30-code-garde-le-titre-de-connexion).
    expect(screen.getByTestId('auth-sheet-heading')).toHaveTextContent('Servi : auth.login');

    await typeCode();
    await settle();
    expect(screen.getByTestId('auth-sheet-heading')).toHaveTextContent('Servi : auth.session.password');
    mockGetForm.mockImplementation((name: string, _record?: string, params: Record<string, string> = {}) => Promise.resolve(definition(name, params)));
  });

  it('compte sans mot de passe (create) : il en choisit un, confirmé, puis connecté', async () => {
    jest.mocked(loginService.login).mockResolvedValue(byEmail);
    jest.mocked(verificationService.verify).mockResolvedValue({ kind: 'password', challenge: 'c-email', mode: 'create' });
    jest.mocked(sessionService.open).mockResolvedValue({ kind: 'session', session: { user, token: 't' } });
    await show();

    await fireEvent.changeText(await screen.findByTestId('field-email'), 'awa@example.test');
    await fireEvent.press(screen.getByTestId('form-submit'));
    await settle();
    await typeCode();

    expect(await screen.findByText('Choisissez un mot de passe')).toBeTruthy();
    expect(screen.queryByTestId('form-action-forgot-password')).toBeNull();
    // Un compte sans mot de passe : le panneau « Se connecter ».
    expect(screen.getByTestId('auth-sheet-heading')).toHaveTextContent('Se connecter');
    await fireEvent.changeText(screen.getByTestId('field-password'), 'secret');
    await fireEvent.changeText(screen.getByTestId('field-password_confirmation'), 'secret');
    await fireEvent.press(screen.getByTestId('form-submit'));
    await settle();

    // Le champ caché `reset`, servi à faux, part avec les valeurs.
    expect(mockGetForm).toHaveBeenLastCalledWith(NEW_PASSWORD, undefined, { challenge: 'c-email' });
    expect(sessionService.open).toHaveBeenCalledWith('c-email', { password: 'secret', password_confirmation: 'secret', reset: false }, 'iPhone');
    expect(mockSignIn).toHaveBeenCalledWith({ user, token: 't' });
  });

  it('à l’inscription, la flèche revient au nouveau mot de passe, renvoyé avec le même défi (décision 2026-11-30-inscription-retour-au-mot-de-passe)', async () => {
    await saveLastSignIn(user, 'email');
    jest.mocked(loginService.login).mockResolvedValue(byEmail);
    jest.mocked(verificationService.verify).mockResolvedValue({ kind: 'password', challenge: 'c-email', mode: 'register' });
    jest.mocked(sessionService.open).mockResolvedValue({ kind: 'register', challenge: 'c-email' });
    await show();
    await settle();
    // « Bon retour » centré ; le code en haut du panneau (décision 2026-11-30-connexion-en-haut-a-gauche).
    expect(contentAlignment()).toBe('center');

    await fireEvent.press(screen.getByTestId('auth-welcome-sign-in'));
    await settle();
    expect(contentAlignment()).toBe('flex-start');
    await typeCode();
    await fireEvent.changeText(await screen.findByTestId('field-password'), 'secret');
    // Le nouveau mot de passe, puis l'inscription, en haut du panneau (décision 2026-11-30-connexion-en-haut-a-gauche).
    expect(contentAlignment()).toBe('flex-start');
    await fireEvent.changeText(screen.getByTestId('field-password_confirmation'), 'secret');
    await fireEvent.press(screen.getByTestId('form-submit'));
    await settle();
    expect(await screen.findByTestId('field-first_name')).toBeTruthy();
    expect(contentAlignment()).toBe('flex-start');

    await fireEvent.press(screen.getByTestId('auth-sheet-back'));
    await settle();
    expect(await screen.findByTestId('field-password_confirmation')).toBeTruthy();
    expect(screen.queryByTestId('field-first_name')).toBeNull();

    await fireEvent.changeText(screen.getByTestId('field-password'), 'secret2');
    await fireEvent.changeText(screen.getByTestId('field-password_confirmation'), 'secret2');
    await fireEvent.press(screen.getByTestId('form-submit'));
    await settle();
    expect(sessionService.open).toHaveBeenLastCalledWith('c-email', expect.objectContaining({ password: 'secret2' }), 'iPhone');
    expect(await screen.findByTestId('field-first_name')).toBeTruthy();
  });

  it('pas de compte (register) : mot de passe confirmé, puis l’inscription (?channel du défi), puis connecté', async () => {
    jest.mocked(loginService.login).mockResolvedValue(bySms);
    jest.mocked(verificationService.verify).mockResolvedValue({ kind: 'password', challenge: 'c-sms', mode: 'register' });
    jest.mocked(sessionService.open).mockResolvedValue({ kind: 'register', challenge: 'c-sms' });
    jest.mocked(registerService.register).mockResolvedValue({ user: { ...user, email: null, email_masked: null }, token: 'u' });
    await show();

    await fireEvent.press(await screen.findByTestId('field-channel-option-phone'));
    await fireEvent.changeText(screen.getByTestId('field-phone'), '790000067');
    await fireEvent.press(screen.getByTestId('form-submit'));
    await settle();
    expect(loginService.login).toHaveBeenCalledWith(expect.objectContaining({ channel: 'phone', phone: '790000067' }));
    await typeCode();

    // Pas de compte : le panneau « S'inscrire » dès le mot de passe, puis à l'inscription.
    await fireEvent.changeText(await screen.findByTestId('field-password'), 'secret');
    expect(screen.getByTestId('auth-sheet-heading')).toHaveTextContent("S'inscrire");
    await fireEvent.changeText(screen.getByTestId('field-password_confirmation'), 'secret');
    await fireEvent.press(screen.getByTestId('form-submit'));
    await settle();
    expect(screen.getByTestId('auth-sheet-heading')).toHaveTextContent("S'inscrire");

    // Identifié par téléphone : l'inscription demande l'e-mail, facultatif.
    expect(mockGetForm).toHaveBeenLastCalledWith('auth.register', undefined, { channel: 'phone' });
    expect(await screen.findByText('Créer votre compte')).toBeTruthy();
    expect(screen.getByTestId('field-email')).toBeTruthy();
    await fireEvent.changeText(screen.getByTestId('field-first_name'), 'Awa');
    await fireEvent.changeText(screen.getByTestId('field-last_name'), 'Diallo');
    await fireEvent.press(screen.getByTestId('form-submit'));
    await settle();

    expect(registerService.register).toHaveBeenCalledWith('c-sms', { first_name: 'Awa', last_name: 'Diallo', email: '' }, 'iPhone');
    expect(mockSignIn).toHaveBeenCalledWith(expect.objectContaining({ token: 'u' }));
    expect(isAuthSheetOpen()).toBe(false);
    expect(router.dismissTo).toHaveBeenCalledWith('/');
    await expect(readLastSignIn()).resolves.toMatchObject({ channel: 'phone', phone: '+41790000067' });
  });

  it('inscription par e-mail : le téléphone facultatif prend l’indicatif mémorisé, pas celui servi', async () => {
    await saveLastSignIn(user, 'email');
    jest.mocked(loginService.login).mockResolvedValue(byEmail);
    jest.mocked(verificationService.verify).mockResolvedValue({ kind: 'password', challenge: 'c-email', mode: 'register' });
    jest.mocked(sessionService.open).mockResolvedValue({ kind: 'register', challenge: 'c-email' });
    jest.mocked(registerService.register).mockResolvedValue({ user, token: 'u' });
    await show();
    await settle();

    await fireEvent.press(screen.getByTestId('auth-welcome-sign-in'));
    await settle();
    await typeCode();
    await fireEvent.changeText(await screen.findByTestId('field-password'), 'secret');
    await fireEvent.changeText(screen.getByTestId('field-password_confirmation'), 'secret');
    await fireEvent.press(screen.getByTestId('form-submit'));
    await settle();

    expect(mockGetForm).toHaveBeenLastCalledWith('auth.register', undefined, { channel: 'email' });
    await fireEvent.changeText(await screen.findByTestId('field-first_name'), 'Awa');
    await fireEvent.changeText(screen.getByTestId('field-last_name'), 'Diallo');
    await fireEvent.press(screen.getByTestId('form-submit'));
    await settle();

    expect(registerService.register).toHaveBeenCalledWith('c-email', expect.objectContaining({ phone_country: 'CH' }), 'iPhone');
  });

  it('compte en attente de suppression : la proposition de le récupérer', async () => {
    jest.mocked(loginService.login).mockResolvedValue(byEmail);
    jest.mocked(verificationService.verify).mockResolvedValue({ kind: 'restore', challenge: 'c-email', deletionDate: '20 décembre 2026' });
    await show();

    await fireEvent.changeText(await screen.findByTestId('field-email'), 'awa@example.test');
    await fireEvent.press(screen.getByTestId('form-submit'));
    await settle();
    await typeCode();

    expect(screen.getByTestId('restore-account')).toBeTruthy();
  });

  it('avec mémoire : « Bon retour, Prénom Nom », l’identifiant masqué, la note ; « Se connecter » envoie le code', async () => {
    await saveLastSignIn(user, 'email');
    jest.mocked(loginService.login).mockResolvedValue(byEmail);
    await show();
    await settle();

    expect(screen.getByTestId('auth-welcome-title')).toHaveTextContent('Bon retour, Awa Diallo');
    expect(screen.getByTestId('auth-welcome-identifier')).toHaveTextContent('a•••@example.test');
    expect(screen.getByTestId('auth-welcome-note')).toHaveTextContent('Nous allons vous envoyer un code par e-mail pour vous connecter.');
    expect(screen.queryByTestId('form-auth.login')).toBeNull();
    // Le logo, comme sans mémoire.
    expect(screen.getByTestId('auth-logo')).toBeTruthy();
    // « Bon retour » : le titre « Se connecter » (décision 2026-11-30-titre-bon-retour), les textes centrés.
    expect(screen.getByTestId('auth-sheet-heading')).toHaveTextContent('Se connecter');
    for (const id of ['auth-welcome-title', 'auth-welcome-identifier', 'auth-welcome-note']) {
      expect(screen.getByTestId(id)).toHaveStyle({ textAlign: 'center' });
    }

    await fireEvent.press(screen.getByTestId('auth-welcome-sign-in'));
    await settle();

    expect(loginService.login).toHaveBeenCalledWith({ channel: 'email', email: 'awa@example.test' });
    expect(screen.getByTestId('form-subtitle')).toHaveTextContent('Nous avons envoyé un code à a•••@example.test.');

    expect(screen.getByTestId('auth-sheet-heading')).toHaveTextContent('Se connecter');
    // La flèche de l'en-tête du panneau revient à « Bon retour », et disparaît.
    await fireEvent.press(screen.getByTestId('auth-sheet-back'));
    expect(screen.getByTestId('auth-welcome')).toBeTruthy();
    expect(screen.queryByTestId('auth-sheet-back')).toBeNull();
  });

  it('avec mémoire par SMS : la note du SMS', async () => {
    await saveLastSignIn(user, 'phone');
    await show();
    await settle();

    expect(screen.getByTestId('auth-welcome-identifier')).toHaveTextContent('+41 ••• 67');
    expect(screen.getByTestId('auth-welcome-note')).toHaveTextContent('Nous allons vous envoyer un code par SMS pour vous connecter.');
  });

  it('« Ce n’est pas vous ? » montre le formulaire et garde la mémoire de l’appareil, l’indicatif mémorisé par défaut', async () => {
    await saveLastSignIn(user, 'email');
    jest.mocked(loginService.login).mockResolvedValue(bySms);
    await show();
    await settle();

    await fireEvent.press(screen.getByTestId('auth-not-you'));
    await settle();

    // L'appareil garde la mémoire : seule une connexion réussie avec un autre compte la remplace.
    await expect(readLastSignIn()).resolves.toMatchObject({ channel: 'email', email: user.email });
    expect(screen.getByTestId('form-auth.login')).toBeTruthy();
    // Le panneau l'oublie : le logo, comme sans mémoire.
    expect(screen.getByTestId('auth-logo')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('field-channel-option-phone'));
    await fireEvent.changeText(screen.getByTestId('field-phone'), '790000067');
    await fireEvent.press(screen.getByTestId('form-submit'));
    await settle();

    expect(loginService.login).toHaveBeenCalledWith({ channel: 'phone', phone: '790000067', phone_country: 'CH' });
  });

  it('« Ce n’est pas vous ? », puis le panneau refermé et rouvert : « Bon retour » revient', async () => {
    await saveLastSignIn(user, 'email');
    await show();
    await settle();

    await fireEvent.press(screen.getByTestId('auth-not-you'));
    await settle();
    expect(screen.getByTestId('form-auth.login')).toBeTruthy();

    await fireEvent.press(screen.getByTestId('auth-sheet-close'));
    await act(async () => openAuthSheet());
    await settle();

    expect(screen.getByTestId('auth-welcome-title')).toBeTruthy();
  });

  it('« Envoyer un nouveau code » : le renvoi, le message dans le bandeau', async () => {
    jest.mocked(loginService.login).mockResolvedValue(byEmail);
    jest.mocked(profileFormService.submit).mockResolvedValue({ kind: 'none' });
    await show();

    await fireEvent.changeText(await screen.findByTestId('field-email'), 'awa@example.test');
    await fireEvent.press(screen.getByTestId('form-submit'));
    await settle();

    expect(screen.getByTestId('auth-code')).toHaveTextContent(/Vous ne l'avez pas reçu \?/);
    await fireEvent.press(screen.getByTestId('form-action-resend'));
    await settle();

    // La route servie, avec le corps servi ; le message servi dans le bandeau (`stay`).
    expect(profileFormService.submit).toHaveBeenCalledWith(
      { method: 'POST', endpoint: '/v1/auth/codes/resend', success: { action: 'stay', message: 'Nouveau code envoyé.' } },
      { challenge: 'c-email' },
    );
    expect(currentToast()?.message).toBe('Nouveau code envoyé.');
  });
});
