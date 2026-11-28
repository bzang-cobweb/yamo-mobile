import { fireEvent, render, screen } from '@testing-library/react-native';

import type { FormValues } from '@/features/form/types';
import { ApiError } from '@/shared/api/errors';
import { I18nContext } from '@/shared/i18n/I18nContext';
import { TEST_I18N } from '@/shared/i18n/test-messages';
import { currentToast } from '@/shared/components/Toast';

import { ChallengeFlow } from '../components/ChallengeFlow';
import { verificationService } from '../services/VerificationService';
import type { Challenge } from '../types';

jest.mock('@/shared/config', () => ({ API_URL: 'http://api.test' }));
jest.mock('../utils/device-name', () => ({ deviceName: () => 'iPhone' }));
jest.mock('../services/VerificationService', () => ({
  verificationService: { verify: jest.fn(), resend: jest.fn() },
}));

/** Chaque formulaire de l'API est remplacé par un bouton qui envoie des valeurs fixes. */
jest.mock('@/features/form/components/FormLoader', () => {
  const { Pressable, Text } = jest.requireActual<typeof import('react-native')>('react-native');

  return {
    FormLoader: ({ name, params, onSubmit }: { name: string; params?: Record<string, string>; onSubmit: (values: FormValues) => Promise<void> }) => (
      <Pressable testID={`submit-${name}`} onPress={() => onSubmit(name === 'auth.code' ? { code: '123456' } : { channel: 'email', email: 'a@b.c' }).catch(() => undefined)}>
        <Text>{name}</Text>
        {/* Le défi demandé au formulaire générique du code (`auth.code?challenge=`). */}
        {params?.challenge !== undefined && <Text testID={`params-${name}`}>{params.challenge}</Text>}
      </Pressable>
    ),
  };
});

const email: Challenge = { challenge: 'abc', channel: 'email', destination: 'j•••@example.com' };
const sms: Challenge = { challenge: 'def', channel: 'sms', destination: '+41 ••• 67' };

async function renderFlow(onVerified = jest.fn().mockResolvedValue(undefined)) {
  const start = jest.fn().mockResolvedValue(email);
  await render(
    <I18nContext.Provider value={TEST_I18N}>
      <ChallengeFlow form="auth.login" start={start} onVerified={onVerified} />
    </I18nContext.Provider>,
  );

  return { start, onVerified };
}

describe('ChallengeFlow', () => {
  beforeEach(() => jest.clearAllMocks());

  it('affiche le formulaire, puis le code envoyé, et ouvre la session une fois le code validé', async () => {
    const session = { user: { id: 1 }, token: 't' };
    jest.mocked(verificationService.verify).mockResolvedValue({ kind: 'session', session } as never);
    const { start, onVerified } = await renderFlow();

    expect(screen.queryByTestId('submit-auth.code')).toBeNull();
    await fireEvent.press(screen.getByTestId('submit-auth.login'));

    expect(start).toHaveBeenCalledWith({ channel: 'email', email: 'a@b.c' });
    // Le formulaire générique du code, pour ce défi ; son sous-titre (servi) dit où le code est parti, pas de note locale.
    expect(screen.getByTestId('params-auth.code')).toHaveTextContent('abc');
    expect(screen.queryByTestId('code-sent')).toBeNull();
    expect(onVerified).not.toHaveBeenCalled();

    await fireEvent.press(screen.getByTestId('submit-auth.code'));

    expect(verificationService.verify).toHaveBeenCalledWith(email, '123456', 'iPhone');
    expect(onVerified).toHaveBeenCalledWith({ kind: 'session', session });
  });

  it('un autre code attendu : affiche sa destination, sans rien ouvrir', async () => {
    jest.mocked(verificationService.verify).mockResolvedValueOnce({ kind: 'pending', challenge: sms });
    const { onVerified } = await renderFlow();

    await fireEvent.press(screen.getByTestId('submit-auth.login'));
    await fireEvent.press(screen.getByTestId('submit-auth.code'));

    expect(screen.getByTestId('params-auth.code')).toHaveTextContent('def');
    expect(onVerified).not.toHaveBeenCalled();
  });

  it('code refusé : reste sur le code, rien n’est ouvert', async () => {
    jest.mocked(verificationService.verify).mockRejectedValue(new ApiError(422, 'faux', { code: ['Code incorrect.'] }));
    const { onVerified } = await renderFlow();

    await fireEvent.press(screen.getByTestId('submit-auth.login'));
    await fireEvent.press(screen.getByTestId('submit-auth.code'));

    expect(screen.getByTestId('submit-auth.code')).toBeTruthy();
    expect(onVerified).not.toHaveBeenCalled();
  });

  it('renvoi : confirme, ou affiche le refus de l’API', async () => {
    await renderFlow();
    await fireEvent.press(screen.getByTestId('submit-auth.login'));

    // Le même texte et le même lien qu'à la connexion.
    expect(screen.getByTestId('code-step')).toHaveTextContent(/Vous ne l'avez pas reçu \?/);
    expect(screen.getByTestId('code-resend')).toHaveTextContent('Envoyer un nouveau code');
    jest.mocked(verificationService.resend).mockResolvedValueOnce(undefined);
    await fireEvent.press(screen.getByTestId('code-resend'));
    expect(verificationService.resend).toHaveBeenCalledWith(email);
    // Dans le bandeau flottant (décision 2026-11-21-bandeau-messages).
    expect(currentToast()).toMatchObject({ message: 'Nouveau code envoyé.', tone: 'success' });

    jest.mocked(verificationService.resend).mockRejectedValueOnce(new ApiError(422, 'tôt', { code: ['Attendez une minute.'] }));
    await fireEvent.press(screen.getByTestId('code-resend'));
    expect(currentToast()).toMatchObject({ message: 'Attendez une minute.', tone: 'danger' });
  });

  it('retour : revient au premier formulaire', async () => {
    await renderFlow();
    await fireEvent.press(screen.getByTestId('submit-auth.login'));
    await fireEvent.press(screen.getByTestId('code-back'));

    expect(screen.getByTestId('submit-auth.login')).toBeTruthy();
  });
});
