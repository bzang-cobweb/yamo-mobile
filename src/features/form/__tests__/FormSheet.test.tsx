import { render, screen } from '@testing-library/react-native';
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
  const { Text } = jest.requireActual<typeof import('react-native')>('react-native');

  return {
    formTitle: (definition?: { navigation_title?: string | null }) => definition?.navigation_title ?? '',
    profileContentStyle: {},
    ProfileForm: ({ form }: { form: string }) => <Text testID="served-form">{form}</Text>,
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
