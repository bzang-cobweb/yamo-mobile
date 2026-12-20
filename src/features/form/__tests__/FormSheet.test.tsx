import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import { I18nContext } from '@/shared/i18n/I18nContext';
import { TEST_I18N } from '@/shared/i18n/test-messages';

import { FormSheet } from '../components/FormSheet';

jest.mock('@/shared/config', () => ({ API_URL: 'http://api.test' }));
jest.mock('expo-symbols', () => ({ SymbolView: () => null }));
const mockShowToast = jest.fn();
jest.mock('@/shared/components/Toast', () => ({ ...jest.requireActual('@/shared/components/Toast'), showToast: (...args: unknown[]) => mockShowToast(...args) }));
jest.mock('react-native-safe-area-context', () => ({
  SafeAreaProvider: ({ children }: { children: React.ReactNode }) => children,
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));
// Le formulaire lui-même est testé à part : ici, le panneau qui le porte.
jest.mock('@/features/auth/screens/ProfileFormScreen', () => {
  const { Pressable, Text } = jest.requireActual<typeof import('react-native')>('react-native');
  const { useContext, useState } = jest.requireActual<typeof import('react')>('react');
  const { SuccessHandlersContext } = jest.requireActual<typeof import('@/features/auth/utils/after-success')>('@/features/auth/utils/after-success');
  const { useBackStep, useFormStep } = jest.requireActual<typeof import('@/shared/navigation/BackStack')>('@/shared/navigation/BackStack');

  // Un envoi dont la suite servie est `close` : le formulaire appelle le « fermer » du panneau qui l'entoure. Deux étapes,
  // comme `DynamicForm` : son étape, et le retour à la précédente.
  function ProfileForm({ form }: { form: string }) {
    const handlers = useContext(SuccessHandlersContext);
    const [step, setStep] = useState(0);
    useFormStep(step);
    useBackStep(step > 0, () => setStep(step - 1));

    return (
      <>
        {/* Un envoi dont la suite servie est `next` : le formulaire que désigne la réponse. */}
        <Pressable testID="served-form-follow" onPress={() => handlers.next?.('/forms/subscription.confirmation?record=12', 'Abonnement choisi.')} />
        <Pressable testID="served-form-close" onPress={() => handlers.close?.('Pack demandé')}>
          <Text testID="served-form">{form}</Text>
        </Pressable>
        <Pressable testID="served-form-next" onPress={() => setStep(step + 1)}>
          <Text testID="served-form-step">{step}</Text>
        </Pressable>
      </>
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

let mockClient = new QueryClient();

async function show() {
  await render(
    <QueryClientProvider client={mockClient}>
      <I18nContext.Provider value={TEST_I18N}>
      <FormSheet link="/forms/offer.booking.answer?record=9" onClose={jest.fn()} onDone={jest.fn()} testID="sheet" />
    </I18nContext.Provider>
      </QueryClientProvider>,
  );

  return StyleSheet.flatten(screen.getByTestId('sheet').props.style);
}

describe('FormSheet : un formulaire envoyé est oublié (contrat web 2026-12-20-bloquer-un-membre)', () => {
  it('envoyé, sa définition gardée disparaît : rouvert, il est relu ; les autres restent', async () => {
    mockFit = undefined;
    mockClosable = undefined;
    mockClient = new QueryClient();
    mockClient.setQueryData(['form', 'offer.booking.answer', '9', 'fr', {}], { title: 'Répondre' });
    mockClient.setQueryData(['form', 'other.form', null, 'fr', {}], { title: 'Autre' });
    const done = jest.fn();
    await render(
      <QueryClientProvider client={mockClient}>
        <I18nContext.Provider value={TEST_I18N}>
          <FormSheet link="/forms/offer.booking.answer?record=9" onClose={jest.fn()} onDone={done} testID="sheet" />
        </I18nContext.Provider>
      </QueryClientProvider>,
    );

    await fireEvent.press(await screen.findByTestId('served-form-close'));

    expect(done).toHaveBeenCalledWith('Pack demandé');

    expect(mockClient.getQueryData(['form', 'offer.booking.answer', '9', 'fr', {}])).toBeUndefined();
    expect(mockClient.getQueryData(['form', 'other.form', null, 'fr', {}])).toEqual({ title: 'Autre' });
  });
});

describe('FormSheet : la flèche de retour d’un formulaire à étapes (décision web 2026-12-16-prendre-un-pack-depuis-une-offre)', () => {
  it('à partir de la deuxième étape, la flèche de l’en-tête revient à la précédente ; à la première, aucune', async () => {
    mockFit = undefined;
    mockClosable = undefined;
    await show();

    expect(screen.queryByTestId('sheet-back')).toBeNull();
    await fireEvent.press(screen.getByTestId('served-form-next'));
    expect(screen.getByTestId('served-form-step')).toHaveTextContent('1');
    await fireEvent.press(screen.getByTestId('sheet-back'));
    expect(screen.getByTestId('served-form-step')).toHaveTextContent('0');
    expect(screen.queryByTestId('sheet-back')).toBeNull();
  });
});

describe('FormSheet : l’étape servie après l’envoi (suite `next`, décision web 2026-12-17-etape-apres-envoi)', () => {
  it('le formulaire que désigne la réponse prend la place du formulaire envoyé, dans le même panneau, qui reste ouvert', async () => {
    mockFit = undefined;
    mockClosable = undefined;
    const onDone = jest.fn();
    await render(
      <QueryClientProvider client={mockClient}>
      <I18nContext.Provider value={TEST_I18N}>
        <FormSheet link="/forms/subscription.extend?record=partner.5" onClose={jest.fn()} onDone={onDone} testID="sheet" />
      </I18nContext.Provider>
      </QueryClientProvider>,
    );
    expect(screen.getByTestId('served-form')).toHaveTextContent('subscription.extend');

    await fireEvent.press(screen.getByTestId('served-form-follow'));

    expect(screen.getByTestId('served-form')).toHaveTextContent('subscription.confirmation');
    expect(screen.getByTestId('sheet')).toBeTruthy();
    expect(onDone).not.toHaveBeenCalled();
    // Le message tout de suite, pas à la fermeture.
    expect(mockShowToast).toHaveBeenCalledWith('Abonnement choisi.');
    // Fermé ensuite : une fin d'envoi, sans message, l'écran dessous se relit (« Paiement en attente » sur la page du
    // partenaire).
    await fireEvent.press(screen.getByTestId('sheet-close'));
    expect(onDone).toHaveBeenCalledWith('');
  });
});

describe('FormSheet : la hauteur servie par le formulaire (décision 2026-12-01-panneau-hauteur-servie)', () => {
  it('la suite `close` d’un envoi ferme le panneau, avec son message (« prendre un pack reste sur le formulaire »)', async () => {
    mockFit = undefined;
    mockClosable = undefined;
    const onDone = jest.fn();
    const view = await render(
      <QueryClientProvider client={mockClient}>
      <I18nContext.Provider value={TEST_I18N}>
        <FormSheet link="/forms/subscription.pack.buy?record=3" onClose={jest.fn()} onDone={onDone} testID="buy-sheet" />
      </I18nContext.Provider>
      </QueryClientProvider>,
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
