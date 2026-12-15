import { fireEvent, render, screen } from '@testing-library/react-native';

import { SubmitButton } from '../components/DynamicForm';

jest.mock('@/shared/config', () => ({ API_URL: 'http://api.test' }));

// Le premier appui après une frappe se perdait : `TextInput` gardait la main (iOS), le bouton ne recevait que le toucher
// brut. Un toucher bref sur le bouton envoie alors quand même, une seule fois.
describe('SubmitButton', () => {
  const touch = (pageX: number, pageY: number) => ({ nativeEvent: { pageX, pageY } });

  it('envoie sur un toucher bref quand l’appui normal ne lui est pas parvenu', async () => {
    const onPress = jest.fn();
    await render(<SubmitButton label="Enregistrer" busy={false} submitting={false} destructive={false} onPress={onPress} />);

    const button = screen.getByTestId('form-submit');
    await fireEvent(button, 'touchStart', touch(100, 700));
    await fireEvent(button, 'touchEnd', touch(102, 701));

    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('pas de second envoi quand l’appui normal a lieu, ni sur un glissé, ni occupé', async () => {
    const onPress = jest.fn();
    const { rerender } = await render(<SubmitButton label="Enregistrer" busy={false} submitting={false} destructive={false} onPress={onPress} />);
    const button = screen.getByTestId('form-submit');

    // L'appui normal : seul `onPress` du bouton envoie.
    await fireEvent(button, 'touchStart', touch(100, 700));
    await fireEvent(button, 'pressIn');
    await fireEvent(button, 'touchEnd', touch(100, 700));
    expect(onPress).not.toHaveBeenCalled();

    // Un glissé.
    await fireEvent(button, 'touchStart', touch(100, 700));
    await fireEvent(button, 'touchEnd', touch(100, 760));
    expect(onPress).not.toHaveBeenCalled();

    // Occupé (envoi en cours).
    await rerender(<SubmitButton label="Enregistrer" busy submitting destructive={false} onPress={onPress} />);
    await fireEvent(screen.getByTestId('form-submit'), 'touchStart', touch(100, 700));
    await fireEvent(screen.getByTestId('form-submit'), 'touchEnd', touch(100, 700));
    expect(onPress).not.toHaveBeenCalled();
  });
});
