import { fireEvent, render, screen } from '@testing-library/react-native';
import { Alert, Text } from 'react-native';

import { ActionHost, ActionIcon, deleteAction } from '../ActionIcon';

const mockPush = jest.fn();
const mockSubmitAndFollow = jest.fn(() => Promise.resolve());

jest.mock('@/shared/config', () => ({ API_URL: 'http://api.test' }));
jest.mock('expo-router', () => ({ router: { push: (...args: unknown[]) => mockPush(...args), navigate: jest.fn(), back: jest.fn() } }));
jest.mock('@/features/auth/utils/after-success', () => ({
  submitAndFollow: (...args: unknown[]) => mockSubmitAndFollow(...(args as [])),
  useSuccessHandlers: () => ({}),
}));

const REMOVE = { label: 'Retirer du pack', confirm: 'Retirer ?', method: 'DELETE' as const, endpoint: '/v1/subscription-packs/2/offers/7', success: { action: 'back' as const, message: 'Retirée' }, on_image: true, confirm_on_image: true };

describe('ActionIcon (décision web 2026-12-15-composant-icone-action)', () => {
  beforeEach(() => {
    mockPush.mockClear();
    mockSubmitAndFollow.mockClear();
  });

  it("un formulaire servi en panneau s'ouvre dans le panneau de l'écran hôte", async () => {
    const onSheet = jest.fn();
    await render(
      <ActionHost onSheet={onSheet}>
        <ActionIcon action={{ label: 'Retirer', form: { form: 'subscription.pack.remove_offer', record: '2.7' }, opens_in: 'sheet' }} testID="icon">
          <Text>x</Text>
        </ActionIcon>
      </ActionHost>,
    );

    await fireEvent.press(screen.getByTestId('icon'));

    expect(onSheet).toHaveBeenCalledWith('/profile/subscription.pack.remove_offer?record=2.7');
    expect(mockPush).not.toHaveBeenCalled();
  });

  it("sans hôte, le même formulaire s'ouvre en page", async () => {
    await render(
      <ActionIcon action={{ label: 'Retirer', form: { form: 'subscription.pack.remove_offer', record: '2.7' }, opens_in: 'sheet' }} testID="icon">
        <Text>x</Text>
      </ActionIcon>,
    );

    await fireEvent.press(screen.getByTestId('icon'));

    expect(mockPush).toHaveBeenCalledWith({ pathname: '/profile/[form]', params: { form: 'subscription.pack.remove_offer', record: '2.7' } });
  });

  it('un lien ouvre son écran', async () => {
    await render(
      <ActionIcon action={{ label: 'Discussion', link: '/threads/4' }} testID="icon">
        <Text>x</Text>
      </ActionIcon>,
    );

    await fireEvent.press(screen.getByTestId('icon'));

    expect(mockPush).toHaveBeenCalledWith('/threads/4');
  });

  it("un retrait avec confirmation demande d'abord, puis envoie", async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation((_title, _message, buttons) => buttons?.[1]?.onPress?.());
    const onDone = jest.fn();
    await render(
      <ActionHost onDone={onDone}>
        <ActionIcon action={deleteAction(REMOVE)} testID="icon">
          <Text>x</Text>
        </ActionIcon>
      </ActionHost>,
    );

    await fireEvent.press(screen.getByTestId('icon'));

    expect(alert).toHaveBeenCalledWith('Retirer ?', undefined, expect.any(Array));
    expect(mockSubmitAndFollow).toHaveBeenCalled();
    alert.mockRestore();
  });

  it('deleteAction : la croix sur la photo retire sans confirmation sauf si le serveur la demande ; un formulaire servi passe avant', () => {
    expect(deleteAction({ ...REMOVE, confirm_on_image: false }, true).confirm).toBeNull();
    expect(deleteAction(REMOVE, true).confirm).toBe('Retirer ?');
    expect(deleteAction({ ...REMOVE, form: { form: 'subscription.pack.remove_offer', record: '2.7' } })).toEqual({
      label: 'Retirer du pack',
      style: 'destructive',
      form: { form: 'subscription.pack.remove_offer', record: '2.7' },
      opens_in: 'sheet',
    });
  });
});
