import { afterSuccess, type SuccessHandlers } from '../utils/after-success';

jest.mock('@/shared/config', () => ({ API_URL: 'http://api.test' }));
jest.mock('expo-router', () => ({ router: { replace: jest.fn(), back: jest.fn(), push: jest.fn() } }));
jest.mock('@/shared/components/Toast', () => ({ showToast: jest.fn() }));

function handlers(overrides: Partial<SuccessHandlers> = {}): SuccessHandlers {
  return { back: jest.fn(), profile: jest.fn(), signOut: jest.fn(), ...overrides };
}

describe('afterSuccess : la suite `next` (décision web 2026-12-17-etape-apres-envoi)', () => {
  it('ouvre le formulaire que désigne la réponse, avec le message', async () => {
    const next = jest.fn();
    await afterSuccess({ action: 'next', message: 'Abonnement choisi.' }, handlers({ next }), '/profile/subscription.confirmation?record=12');

    expect(next).toHaveBeenCalledWith('/profile/subscription.confirmation?record=12', 'Abonnement choisi.');
  });

  it('sans lien dans la réponse : comme `close`, sinon retour', async () => {
    const close = jest.fn();
    await afterSuccess({ action: 'next', message: 'Abonnement choisi.' }, handlers({ close, next: jest.fn() }), null);
    expect(close).toHaveBeenCalledWith('Abonnement choisi.');

    const back = jest.fn();
    await afterSuccess({ action: 'next', message: 'Abonnement choisi.' }, handlers({ back }), null);
    expect(back).toHaveBeenCalledWith('Abonnement choisi.');
  });
});
