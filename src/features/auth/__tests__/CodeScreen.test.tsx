import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';

import type { FormDefinition } from '@/features/form/types';
import { ApiError } from '@/shared/api/errors';
import { currentToast } from '@/shared/components/Toast';
import { I18nContext } from '@/shared/i18n/I18nContext';
import { TEST_I18N } from '@/shared/i18n/test-messages';

import { AuthContext } from '../context/AuthContext';
import { CodeScreen } from '../screens/CodeScreen';
import { profileFormService } from '../services/ProfileFormService';
import { verificationService } from '../services/VerificationService';
import type { AuthContextValue, Challenge } from '../types';
import { isCodePageOpen, settleCodePage, verifyByCode, type VerifiedResult } from '../utils/code-page';

// La page « Code de confirmation » du profil (décision 2026-11-28-app-page-du-code) : le vrai formulaire du code, sa
// définition servie simulée (`submit.hidden`, comme le serveur).
jest.mock('@/shared/config', () => ({ API_URL: 'http://api.test' }));
// La pile qui présente la modale (`profile/(modal)`) : la croix du code la ferme (décision
// 2026-11-29-app-formulaire-en-modale).
const mockModal = { canGoBack: () => true, goBack: jest.fn() };
// La place de la page dans la pile de la modale : 0, seule ; 1, ouverte par un formulaire.
let mockIndex = 0;
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), canGoBack: () => true },
  useNavigation: () => ({ getState: () => ({ index: mockIndex }), push: (screen: string) => jest.requireMock<typeof import('expo-router')>('expo-router').router.push(`/profile/${screen}`), getParent: () => mockModal }),
  useRootNavigationState: () => undefined,
  useNavigationContainerRef: () => ({ getRootState: () => undefined, dispatch: jest.fn() }),
}));
jest.mock('expo-symbols', () => ({ SymbolView: () => null }));
jest.mock('react-native-safe-area-context', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');

  return { SafeAreaView: View, useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }) };
});
jest.mock('../utils/device-name', () => ({ deviceName: () => 'iPhone' }));
jest.mock('../services/VerificationService', () => ({ verificationService: { verify: jest.fn() } }));
// Le renvoi servi sous le code appelle sa route : l'envoi simulé, la lecture de l'envoi réelle.
jest.mock('../services/ProfileFormService', () => ({
  ...jest.requireActual<typeof import('../services/ProfileFormService')>('../services/ProfileFormService'),
  profileFormService: { submit: jest.fn() },
}));

const code: FormDefinition = {
  name: 'auth.code',
  title: null,
  subtitle: 'Saisissez le code envoyé.',
  submit: { label: 'Valider', hidden: true },
  fields: [{ name: 'code', type: 'code', label: 'Code', placeholder: null, help: null, required: true, default: null, options: [] }],
  // Un défi du profil : seulement le renvoi, comme le serveur (décision 2026-11-28-actions-sous-formulaire).
  after_submit: [
    {
      type: 'link',
      key: 'resend',
      label: 'Envoyer un nouveau code',
      prefix: "Vous ne l'avez pas reçu ?",
      submission: { method: 'POST', endpoint: '/v1/auth/codes/resend', destructive: false, success: { action: 'stay', message: 'Nouveau code envoyé.' }, body: { challenge: 'abc' } },
    },
  ],
};
const mockUseFormDefinition = jest.fn();
jest.mock('@/features/form/hooks/useFormDefinition', () => ({
  useFormDefinition: (...args: unknown[]) => {
    mockUseFormDefinition(...args);

    return { data: code, isPending: false, isError: false };
  },
}));

const sms: Challenge = { challenge: 'abc', channel: 'sms', destination: '+41 ••• 67' };
const email: Challenge = { challenge: 'def', channel: 'email', destination: 'j•••@example.com' };
const user = { id: 1, phone_verified: true };

/** La route `/profile/code` : montée par `router.push`, démontée par `router.back` (la pile). */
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

const setUser = jest.fn();

async function renderRoute() {
  await render(
    <I18nContext.Provider value={TEST_I18N}>
      <AuthContext.Provider value={{ t: TEST_I18N.t, setUser } as unknown as AuthContextValue}>
        <CodeRoute />
      </AuthContext.Provider>
    </I18nContext.Provider>,
  );
}

/** Ouvre la page pour `challenge` ; `outcome()` : le résultat rendu, `'waiting'` tant qu'il n'y en a pas. */
async function open(challenge: Challenge, options?: { applyUser?: boolean }) {
  let outcome: VerifiedResult | null | 'waiting' = 'waiting';
  await act(async () => {
    void verifyByCode(challenge, options).then((result) => {
      outcome = result;
    });
  });

  return () => outcome;
}

describe('CodeScreen (la page du code du profil)', () => {
  beforeEach(() => jest.clearAllMocks());
  afterEach(async () => {
    await act(async () => settleCodePage(null));
  });

  it('ouverte par un formulaire, dans sa modale : la flèche revient au formulaire, la croix ferme la modale (décision 2026-11-29-code-retour-et-alignement)', async () => {
    mockIndex = 1;
    try {
      await renderRoute();
      await open(sms);

      expect(screen.getByTestId('back-header-link')).toBeTruthy();
      await fireEvent.press(screen.getByTestId('back-header-close'));
      expect(mockModal.goBack).toHaveBeenCalledTimes(1);
    } finally {
      mockIndex = 0;
    }
  });

  it('une page « Code de confirmation » : la croix à droite, pas de flèche, pas de bouton, le renvoi', async () => {
    await renderRoute();
    await open(sms);

    expect(router.push).toHaveBeenCalledWith('/profile/code');
    expect(screen.getByTestId('back-header-title')).toHaveTextContent('Code de confirmation');
    expect(screen.getByTestId('back-header-close')).toHaveProp('accessibilityLabel', 'Fermer');
    expect(screen.queryByTestId('back-header-link')).toBeNull();
    // Le formulaire générique du code, pour ce défi ; servi sans bouton.
    expect(mockUseFormDefinition).toHaveBeenCalledWith('auth.code', undefined, { challenge: 'abc' });
    expect(screen.getByText('Saisissez le code envoyé.')).toBeTruthy();
    expect(screen.queryByTestId('form-submit')).toBeNull();
    expect(screen.getByTestId('code-step')).toHaveTextContent(/Vous ne l'avez pas reçu \?/);
    expect(screen.getByTestId('form-action-resend')).toHaveTextContent('Envoyer un nouveau code');
    expect(screen.queryByTestId('form-action-other-way')).toBeNull();
  });

  it('le sixième chiffre envoie le code ; juste : retour à l’écran d’avant, le compte repris, le résultat rendu', async () => {
    jest.mocked(verificationService.verify).mockResolvedValue({ kind: 'user', user } as never);
    await renderRoute();
    const outcome = await open(sms);

    await fireEvent.changeText(screen.getByTestId('field-code'), '123456');

    expect(verificationService.verify).toHaveBeenCalledWith(sms, '123456', 'iPhone');
    expect(router.back).toHaveBeenCalledTimes(1);
    expect(setUser).toHaveBeenCalledWith(user);
    await waitFor(() => expect(outcome()).toEqual({ kind: 'user', user }));
    expect(isCodePageOpen()).toBe(false);
    expect(screen.queryByTestId('code-step')).toBeNull();
  });

  it('l’appelant qui reprend le compte lui-même : la page ne le touche pas', async () => {
    jest.mocked(verificationService.verify).mockResolvedValue({ kind: 'user', user } as never);
    await renderRoute();
    const outcome = await open(sms, { applyUser: false });

    await fireEvent.changeText(screen.getByTestId('field-code'), '123456');

    await waitFor(() => expect(outcome()).toEqual({ kind: 'user', user }));
    expect(setUser).not.toHaveBeenCalled();
  });

  it('un code suivant (pending) : demandé dans la même page, rien n’est rendu avant le dernier', async () => {
    jest.mocked(verificationService.verify).mockResolvedValueOnce({ kind: 'pending', challenge: email }).mockResolvedValueOnce({ kind: 'user', user } as never);
    await renderRoute();
    const outcome = await open(sms);

    await fireEvent.changeText(screen.getByTestId('field-code'), '123456');

    expect(router.back).not.toHaveBeenCalled();
    expect(outcome()).toBe('waiting');
    expect(mockUseFormDefinition).toHaveBeenLastCalledWith('auth.code', undefined, { challenge: 'def' });
    // Un autre code repart d'un champ vide.
    expect(screen.getByTestId('field-code')).toHaveProp('value', '');

    await fireEvent.changeText(screen.getByTestId('field-code'), '654321');

    expect(verificationService.verify).toHaveBeenLastCalledWith(email, '654321', 'iPhone');
    await waitFor(() => expect(outcome()).toEqual({ kind: 'user', user }));
  });

  it('code refusé : la page reste, rien n’est rendu', async () => {
    jest.mocked(verificationService.verify).mockRejectedValue(new ApiError(422, 'faux', { code: ['Code incorrect.'] }));
    await renderRoute();
    const outcome = await open(sms);

    await fireEvent.changeText(screen.getByTestId('field-code'), '123456');

    expect(screen.getByText('Code incorrect.')).toBeTruthy();
    expect(router.back).not.toHaveBeenCalled();
    expect(isCodePageOpen()).toBe(true);
    expect(outcome()).toBe('waiting');
  });

  it('la croix ferme toute la modale sans valider : retour à l’écran qui l’a ouverte, `null` rendu', async () => {
    await renderRoute();
    const outcome = await open(sms);

    await fireEvent.press(screen.getByTestId('back-header-close'));

    expect(mockModal.goBack).toHaveBeenCalledTimes(1);
    expect(router.back).not.toHaveBeenCalled();
    expect(screen.queryByTestId('code-step')).toBeNull();
    await waitFor(() => expect(outcome()).toBeNull());
    expect(verificationService.verify).not.toHaveBeenCalled();
    expect(isCodePageOpen()).toBe(false);
  });

  it('renvoi : demande un nouveau code pour ce défi', async () => {
    jest.mocked(profileFormService.submit).mockResolvedValueOnce({ kind: 'none' });
    await renderRoute();
    await open(sms);

    await fireEvent.press(screen.getByTestId('form-action-resend'));

    expect(profileFormService.submit).toHaveBeenCalledWith(expect.objectContaining({ method: 'POST', endpoint: '/v1/auth/codes/resend' }), { challenge: 'abc' });
    await waitFor(() => expect(currentToast()).toMatchObject({ message: 'Nouveau code envoyé.', tone: 'success' }));
  });

  it('ouverte sans défi (lien direct) : revient aussitôt', async () => {
    await render(
      <I18nContext.Provider value={TEST_I18N}>
        <AuthContext.Provider value={{ t: TEST_I18N.t, setUser } as unknown as AuthContextValue}>
          <CodeScreen />
        </AuthContext.Provider>
      </I18nContext.Provider>,
    );

    expect(router.back).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId('code-step')).toBeNull();
  });
});
