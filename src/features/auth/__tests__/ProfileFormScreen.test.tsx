import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert } from 'react-native';

import type { FormDefinition, FormValues } from '@/features/form/types';
import { I18nContext } from '@/shared/i18n/I18nContext';
import { TEST_I18N } from '@/shared/i18n/test-messages';

import { AuthContext } from '../context/AuthContext';
import { CodeScreen } from '../screens/CodeScreen';
import { formTitle, ProfileFormScreen } from '../screens/ProfileFormScreen';
import { verificationService } from '../services/VerificationService';
import type { AuthContextValue } from '../types';
import { currentToast, hideToast } from '@/shared/components/Toast';
import { isCodePageOpen, settleCodePage } from '../utils/code-page';

jest.mock('@/shared/config', () => ({ API_URL: 'http://api.test' }));
jest.mock('expo-symbols', () => ({ SymbolView: () => null }));
// La pile qui présente la modale (`profile/(modal)`) : la croix du code la ferme (décision
// 2026-11-29-app-formulaire-en-modale).
const mockModal = { canGoBack: () => true, goBack: jest.fn() };
jest.mock('expo-router', () => ({ router: { dismissTo: jest.fn(), back: jest.fn(), push: jest.fn(), canGoBack: () => true }, useNavigation: () => ({ getState: () => ({ index: 0 }), push: (screen: string) => jest.requireMock<typeof import('expo-router')>('expo-router').router.push(`/profile/${screen}`), getParent: () => mockModal }), useRootNavigationState: () => undefined, useNavigationContainerRef: () => ({ getRootState: () => undefined, dispatch: jest.fn() }) }));
jest.mock('react-native-safe-area-context', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');

  return { SafeAreaView: View, useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }) };
});

const mockRequest = jest.fn();
jest.mock('@/shared/api/ApiClient', () => ({ apiClient: { request: (...args: unknown[]) => mockRequest(...args) } }));
jest.mock('../services/VerificationService', () => ({ verificationService: { verify: jest.fn() } }));

let mockDefinition: FormDefinition;
const mockUseFormDefinition = jest.fn();
const mockRefetch = jest.fn().mockResolvedValue(undefined);
jest.mock('@/features/form/hooks/useFormDefinition', () => ({
  useFormDefinition: (...args: unknown[]) => {
    mockUseFormDefinition(...args);

    return { data: mockDefinition, isPending: false, isError: false, refetch: mockRefetch };
  },
}));

/** Chaque formulaire de l'API est remplacé par un bouton qui envoie des valeurs fixes. */
jest.mock('@/features/form/components/FormLoader', () => {
  const { Pressable, Text } = jest.requireActual<typeof import('react-native')>('react-native');

  return {
    FormLoader: ({ name, record, params, onSubmit }: { name: string; record?: string; params?: Record<string, string>; onSubmit: (values: FormValues) => Promise<void> }) => (
      <Pressable testID={`submit-${name}`} accessibilityHint={record} accessibilityLabel={JSON.stringify(params ?? null)} onPress={() => {
        // Sans attendre l'envoi : un code demandé le laisse en cours tant que sa page est ouverte.
        void onSubmit(name === 'auth.code' ? { code: '123456' } : { enabled: true }).catch(() => undefined);
      }}>
        <Text>{name}</Text>
      </Pressable>
    ),
  };
});

/** Un formulaire que l'app ne connaît pas : tout vient de sa définition. */
function definition(submit: Partial<FormDefinition['submit']> = {}): FormDefinition {
  return {
    name: 'notifications.settings',
    title: 'Notifications',
    subtitle: null,
    fields: [],
    submit: { label: 'Enregistrer', method: 'PATCH', endpoint: '/v1/notifications', success: { action: 'profile', message: 'Notifications enregistrées.' }, ...submit },
  };
}

const user = { id: 1, full_name: 'Jeanne Dupont', locale: 'en' };

/**
 * La page du code (`/profile/code`, décision 2026-11-28-app-page-du-code), par-dessus le formulaire : montée par
 * `router.push`, démontée par `router.back` (la pile).
 */
function CodeRoute() {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    jest.mocked(router.push).mockImplementation((href) => {
      if (href === '/profile/code') {
        setOpen(true);
      }
    });
    jest.mocked(router.back).mockImplementation(() => setOpen(false));
    mockModal.goBack.mockImplementation(() => setOpen(false));
  }, []);

  return open ? <CodeScreen /> : null;
}

async function renderScreen(record?: string, params?: Record<string, string>, page = false) {
  const auth = { t: TEST_I18N.t, setUser: jest.fn(), signOut: jest.fn().mockResolvedValue(undefined) };
  await render(
    <I18nContext.Provider value={TEST_I18N}>
      <AuthContext.Provider value={auth as unknown as AuthContextValue}>
        <ProfileFormScreen form="notifications.settings" record={record} params={params} page={page} />
        <CodeRoute />
      </AuthContext.Provider>
    </I18nContext.Provider>,
  );

  return auth;
}

describe('ProfileFormScreen (tout formulaire du profil, sans le connaître d’avance)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    hideToast();
    mockDefinition = definition();
  });
  afterEach(async () => {
    await act(async () => settleCodePage(null));
  });

  it('affiche le titre servi par l’API dans l’en-tête, envoie au point d’API décrit et revient au profil avec le message', async () => {
    mockRequest.mockResolvedValue(undefined);
    const auth = await renderScreen();

    expect(screen.getByText('Notifications')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('submit-notifications.settings'));

    expect(mockRequest).toHaveBeenCalledWith('/v1/notifications', { method: 'PATCH', body: { enabled: true } });
    expect(auth.setUser).not.toHaveBeenCalled();
    expect(router.dismissTo).toHaveBeenCalledWith('/profile');
    expect(currentToast()?.message).toBe('Notifications enregistrées.');
  });

  it('en page : la flèche de retour, pas la croix de la modale (décision 2026-11-29-notifications-et-preferences-en-page)', async () => {
    await renderScreen(undefined, undefined, false);
    expect(screen.getByTestId('back-header-close')).toBeTruthy();

    await renderScreen(undefined, undefined, true);
    expect(screen.queryByTestId('back-header-close')).toBeNull();
    expect(screen.getByTestId('back-header-link')).toBeTruthy();
  });

  it('sans bouton d’envoi, un envoi inconnu n’est pas une erreur (décision 2026-11-29-formulaire-sans-bouton-sans-envoi)', async () => {
    mockDefinition = definition({ method: 'GET', hidden: true });
    await renderScreen();
    expect(screen.queryByTestId('profile-form-unsupported')).toBeNull();

    mockDefinition = definition({ method: 'GET' });
    await renderScreen();
    expect(screen.getByTestId('profile-form-unsupported')).toBeTruthy();
  });

  it('le compte renvoyé est mis à jour dans l’app (langue comprise)', async () => {
    mockRequest.mockResolvedValue({ data: user });
    const auth = await renderScreen();

    await fireEvent.press(screen.getByTestId('submit-notifications.settings'));

    expect(auth.setUser).toHaveBeenCalledWith(user);
    expect(router.dismissTo).toHaveBeenCalledWith('/profile');
  });

  it('un code demandé : la page du code, puis compte mis à jour, retour à l’écran d’avant et au profil', async () => {
    const challenge = { challenge: 'abc', channel: 'email', destination: 'j•••@example.com' };
    mockRequest.mockResolvedValue(challenge);
    (verificationService.verify as jest.Mock).mockResolvedValue({ kind: 'user', user });
    const auth = await renderScreen();

    await fireEvent.press(screen.getByTestId('submit-notifications.settings'));

    // Une page, pas un panneau, titrée comme le formulaire de départ (décision 2026-11-29-titre-du-code), la croix à
    // droite, pas de flèche.
    expect(router.push).toHaveBeenCalledWith('/profile/code');
    expect(router.dismissTo).not.toHaveBeenCalled();
    expect(screen.getByTestId('code-step')).toBeTruthy();
    expect(screen.queryByText('Code de confirmation')).toBeNull();
    expect(screen.getAllByTestId('back-header-title').map((title) => title.props.children)).toEqual(['Notifications', 'Notifications']);
    // Le formulaire, première page de la modale : sa croix ; le code qui le suit : la flèche vers le formulaire et la croix
    // qui ferme tout (décisions 2026-11-29-app-formulaire-en-modale, 2026-11-29-code-retour-et-alignement).
    expect(screen.getAllByTestId('back-header-close')).toHaveLength(2);
    expect(screen.getAllByTestId('back-header-link')).toHaveLength(1);
    await fireEvent.press(screen.getByTestId('submit-auth.code'));

    expect(verificationService.verify).toHaveBeenCalledWith(challenge, '123456', expect.any(String));
    // La page se retire, puis le formulaire fait sa suite.
    expect(router.back).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId('code-step')).toBeNull();
    await waitFor(() => expect(router.dismissTo).toHaveBeenCalledWith('/profile'));
    expect(auth.setUser).toHaveBeenCalledTimes(1);
    expect(auth.setUser).toHaveBeenCalledWith(user);
    expect(currentToast()?.message).toBe('Notifications enregistrées.');
  });

  it('la croix de la page du code ferme la modale (le formulaire avec), rien n’est validé', async () => {
    mockRequest.mockResolvedValue({ challenge: 'abc', channel: 'email', destination: 'j•••@example.com' });
    const auth = await renderScreen();

    await fireEvent.press(screen.getByTestId('submit-notifications.settings'));
    // La croix de la page du code, posée sur le formulaire.
    await fireEvent.press(screen.getAllByTestId('back-header-close')[1]);

    expect(mockModal.goBack).toHaveBeenCalledTimes(1);
    expect(router.back).not.toHaveBeenCalled();
    expect(screen.queryByTestId('code-step')).toBeNull();
    expect(isCodePageOpen()).toBe(false);
    expect(screen.getByTestId('submit-notifications.settings')).toBeTruthy();
    expect(verificationService.verify).not.toHaveBeenCalled();
    expect(auth.setUser).not.toHaveBeenCalled();
    expect(router.dismissTo).not.toHaveBeenCalled();
    expect(currentToast()).toBeNull();
  });

  it('suite « sign-out » : message, puis déconnexion', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    mockDefinition = definition({ method: 'DELETE', endpoint: '/v1/auth/me', destructive: true, success: { action: 'sign-out', message: 'Votre compte a été supprimé.' } });
    mockRequest.mockResolvedValue(undefined);
    const auth = await renderScreen();

    await fireEvent.press(screen.getByTestId('submit-notifications.settings'));

    expect(mockRequest).toHaveBeenCalledWith('/v1/auth/me', { method: 'DELETE', body: { enabled: true } });
    expect(alert).toHaveBeenCalledWith('Votre compte a été supprimé.');
    expect(auth.signOut).toHaveBeenCalled();
    expect(router.dismissTo).not.toHaveBeenCalled();
  });

  it('supprimer son compte : la raison, le code, puis message et déconnexion (décision 2026-11-27-confidentialite)', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    mockDefinition = definition({ method: 'DELETE', endpoint: '/v1/auth/me', destructive: true, success: { action: 'sign-out', message: 'Votre compte a été supprimé.' } });
    const challenge = { challenge: 'del', channel: 'email', destination: 'j•••@example.com' };
    mockRequest.mockResolvedValue(challenge);
    (verificationService.verify as jest.Mock).mockResolvedValue({ kind: 'user', user });
    const auth = await renderScreen();

    await fireEvent.press(screen.getByTestId('submit-notifications.settings'));

    // Rien n'est supprimé ni déconnecté avant le code.
    expect(auth.signOut).not.toHaveBeenCalled();
    expect(screen.getByTestId('code-step')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('submit-auth.code'));

    expect(verificationService.verify).toHaveBeenCalledWith(challenge, '123456', expect.any(String));
    await waitFor(() => expect(alert).toHaveBeenCalledWith('Votre compte a été supprimé.'));
    expect(auth.signOut).toHaveBeenCalled();
    // Le compte supprimé n'est pas remis dans l'app.
    expect(auth.setUser).not.toHaveBeenCalled();
    expect(router.dismissTo).not.toHaveBeenCalled();
  });

  it('ouvert depuis un item d’une liste : formulaire lié à l’enregistrement, puis retour à la liste avec le message', async () => {
    mockDefinition = definition({ method: 'PATCH', endpoint: '/v1/auth/me/addresses/12', success: { action: 'back', message: 'Adresse enregistrée.' } });
    mockRequest.mockResolvedValue(undefined);
    await renderScreen('12');

    expect(mockUseFormDefinition).toHaveBeenCalledWith('notifications.settings', '12', undefined);
    expect(screen.getByTestId('submit-notifications.settings').props.accessibilityHint).toBe('12');
    await fireEvent.press(screen.getByTestId('submit-notifications.settings'));

    expect(mockRequest).toHaveBeenCalledWith('/v1/auth/me/addresses/12', { method: 'PATCH', body: { enabled: true } });
    expect(router.back).toHaveBeenCalled();
    expect(router.dismissTo).not.toHaveBeenCalled();
    expect(currentToast()?.message).toBe('Adresse enregistrée.');
  });

  it('refusé par l’API : reste sur le formulaire (l’erreur y est affichée)', async () => {
    mockRequest.mockRejectedValue(new Error('422'));
    await renderScreen();

    await fireEvent.press(screen.getByTestId('submit-notifications.settings'));

    expect(router.dismissTo).not.toHaveBeenCalled();
  });

  it.each([
    ['sans envoi décrit', { method: undefined, endpoint: undefined, success: undefined }],
    ['vers une autre adresse', { endpoint: 'https://example.test/v1/notifications' }],
  ])('%s : une erreur, et rien n’est envoyé', async (_name, submit) => {
    mockDefinition = definition(submit);
    await renderScreen();

    expect(screen.getByTestId('profile-form-unsupported')).toBeTruthy();
    expect(screen.queryByTestId('submit-notifications.settings')).toBeNull();
    expect(mockRequest).not.toHaveBeenCalled();
  });

  it('ouvert par une action avec des paramètres : la définition et le formulaire les reçoivent', async () => {
    await renderScreen(undefined, { challenge: 'abc', reset: '1' });

    expect(mockUseFormDefinition).toHaveBeenCalledWith('notifications.settings', undefined, { challenge: 'abc', reset: '1' });
    expect(screen.getByTestId('submit-notifications.settings').props.accessibilityLabel).toBe(JSON.stringify({ challenge: 'abc', reset: '1' }));
  });

  it('suite « stay » : le message, on reste ; « reload » : le message et le formulaire rechargé', async () => {
    mockRequest.mockResolvedValue(undefined);
    mockDefinition = definition({ success: { action: 'stay', message: 'Gardé.' } });
    await renderScreen();

    await fireEvent.press(screen.getByTestId('submit-notifications.settings'));
    await waitFor(() => expect(currentToast()?.message).toBe('Gardé.'));
    expect(router.dismissTo).not.toHaveBeenCalled();
    expect(router.back).not.toHaveBeenCalled();
    expect(mockRefetch).not.toHaveBeenCalled();

    mockDefinition = definition({ success: { action: 'reload', message: 'Rechargé.' } });
    await renderScreen();
    await fireEvent.press(screen.getAllByTestId('submit-notifications.settings').at(-1)!);
    await waitFor(() => expect(currentToast()?.message).toBe('Rechargé.'));
    expect(mockRefetch).toHaveBeenCalled();
    expect(router.dismissTo).not.toHaveBeenCalled();
  });
});

describe('formTitle', () => {
  it('le titre de navigation, sinon le titre ; servi vide, une barre sans titre (« enlever le titre du panel »)', () => {
    expect(formTitle({ navigation_title: 'Barre', title: 'Titre' })).toBe('Barre');
    expect(formTitle({ navigation_title: null, title: 'Titre' })).toBe('Titre');
    expect(formTitle({ navigation_title: '', title: 'Titre' })).toBe('');
  });
});
