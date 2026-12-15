import { fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import { I18nContext } from '@/shared/i18n/I18nContext';
import { TEST_I18N } from '@/shared/i18n/test-messages';

import { FormSheet } from '../components/FormSheet';

jest.mock('@/shared/config', () => ({ API_URL: 'http://api.test' }));
jest.mock('expo-symbols', () => ({ SymbolView: () => null }));
jest.mock('react-native-safe-area-context', () => ({
  SafeAreaProvider: ({ children }: { children: React.ReactNode }) => children,
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));
// Le formulaire lui-même est testé à part : ici, le panneau qui le porte.
jest.mock('@/features/auth/screens/ProfileFormScreen', () => {
  const { Pressable, Text } = jest.requireActual<typeof import('react-native')>('react-native');
  const { useContext } = jest.requireActual<typeof import('react')>('react');
  const { SuccessHandlersContext } = jest.requireActual<typeof import('@/features/auth/utils/after-success')>('@/features/auth/utils/after-success');

  // Un envoi dont la suite servie est `close` : le formulaire appelle le « fermer » du panneau qui l'entoure.
  function ProfileForm({ form }: { form: string }) {
    const handlers = useContext(SuccessHandlersContext);

    return (
      <Pressable testID="served-form-close" onPress={() => handlers.close?.('Pack demandé')}>
        <Text testID="served-form">{form}</Text>
      </Pressable>
    );
  }

  return {
    formTitle: (definition?: { navigation_title?: string | null }) => definition?.navigation_title ?? '',
    profileContentStyle: {},
    ProfileForm,
  };
});
let mockFit: boolean | undefined;
let mockClosable: boolean | undefined;
jest.mock('@/features/form/hooks/useFormDefinition', () => ({
  useFormDefinition: () => ({ data: { navigation_title: 'Répondre', fit_content: mockFit, closable: mockClosable } }),
}));

async function show() {
  await render(
    <I18nContext.Provider value={TEST_I18N}>
      <FormSheet link="/profile/offer.booking.answer?record=9" onClose={jest.fn()} onDone={jest.fn()} testID="sheet" />
    </I18nContext.Provider>,
  );

  return StyleSheet.flatten(screen.getByTestId('sheet').props.style);
}

describe('FormSheet : la hauteur servie par le formulaire (décision 2026-12-01-panneau-hauteur-servie)', () => {
  it('la suite `close` d’un envoi ferme le panneau, avec son message (« prendre un pack reste sur le formulaire »)', async () => {
    mockFit = undefined;
    mockClosable = undefined;
    const onDone = jest.fn();
    const view = await render(
      <I18nContext.Provider value={TEST_I18N}>
        <FormSheet link="/profile/subscription.pack.buy?record=3" onClose={jest.fn()} onDone={onDone} testID="buy-sheet" />
      </I18nContext.Provider>,
    );

    await fireEvent.press(view.getByTestId('served-form-close'));
    expect(onDone).toHaveBeenCalledWith('Pack demandé');
  });

  it('par défaut, à sa taille maximale', async () => {
    mockFit = undefined;

    expect((await show()).marginTop).toBeUndefined();
    expect(screen.getByTestId('served-form')).toHaveTextContent('offer.booking.answer');
  });

  it('`fit_content` servi : à la hauteur du formulaire', async () => {
    mockFit = true;

    expect(await show()).toMatchObject({ marginTop: 'auto' });
  });

  it('la croix, sauf si le formulaire sert `closable: false` (décision 2026-12-01-sans-croix-servi)', async () => {
    mockClosable = undefined;
    await show();
    expect(screen.getByTestId('sheet-close')).toBeTruthy();

    mockClosable = false;
    screen.unmount();
    await show();
    expect(screen.queryByTestId('sheet-close')).toBeNull();
  });

});
