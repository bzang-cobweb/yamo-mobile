import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import { I18nContext } from '@/shared/i18n/I18nContext';
import { TEST_I18N } from '@/shared/i18n/test-messages';
import { currentToast, hideToast } from '@/shared/components/Toast';

import { ListSheet } from '../components/ListSheet';
import * as filterStore from '../utils/filters';

jest.mock('@/shared/config', () => ({ API_URL: 'http://api.test' }));
jest.mock('expo-symbols', () => ({ SymbolView: () => null }));
jest.mock('react-native-safe-area-context', () => ({
  SafeAreaProvider: ({ children }: { children: React.ReactNode }) => children,
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));

// La liste et le formulaire servis sont testés à part : ici, le panneau qui les enchaîne.
const mockListProps = jest.fn();
const mockReload = jest.fn();
jest.mock('@/features/auth/screens/ProfileListScreen', () => {
  const { Pressable, Text } = jest.requireActual<typeof import('react-native')>('react-native');
  const { useSuccessHandlers } = jest.requireActual<typeof import('@/features/auth/utils/after-success')>('@/features/auth/utils/after-success');

  const { useFormLayer } = jest.requireActual<typeof import('@/features/form/hooks/useFormLayer')>('@/features/form/hooks/useFormLayer');

  return {
    ProfileListScreen: (props: { list: string; bare?: boolean; onOpenForm?: (target: { form: string; record?: string }) => void }) => {
      mockListProps(props);
      const handlers = useSuccessHandlers();
      const openLayer = useFormLayer(mockReload, 'layer-form');

      return (
        <>
          {/* Le drapeau d'une carte : son formulaire, posé par-dessus la liste. */}
          <Pressable testID="flag" onPress={() => openLayer?.('/forms/offer.review.report?record=offer_review.7')} />
          <Text testID="served-list">{props.list}</Text>
          {/* Le pied de page « Créer une liste ». */}
          <Pressable testID="footer" onPress={() => props.onOpenForm?.({ form: 'offer.wishlist.create', record: '7' })} />
          {/* Une carte dont l'envoi a la suite `close`. */}
          <Pressable testID="card" onPress={() => handlers.close?.('Enregistrée dans « Été ».')} />
        </>
      );
    },
  };
});
jest.mock('@/features/auth/screens/ProfileFormScreen', () => {
  const { Pressable, Text } = jest.requireActual<typeof import('react-native')>('react-native');
  const { useSuccessHandlers } = jest.requireActual<typeof import('@/features/auth/utils/after-success')>('@/features/auth/utils/after-success');

  return {
    formTitle: (definition?: { navigation_title?: string | null }) => definition?.navigation_title ?? '',
    ProfileForm: ({ form, record, onDone }: { form: string; record?: string; onDone: (success: { action: string; message: string }) => void }) => {
      const handlers = useSuccessHandlers();

      return (
        <>
          <Text testID="served-form">{`${form}:${record}`}</Text>
          <Pressable testID="form-submit" onPress={() => handlers.close?.('Enregistrée dans la nouvelle liste.')} />
          <Pressable testID="form-back" onPress={() => onDone({ action: 'back', message: 'Retour.' })} />
        </>
      );
    },
  };
});
// La hauteur servie par la liste et par le formulaire (décision 2026-12-01-panneau-hauteur-servie).
let mockListFit: boolean | undefined;
let mockFormFit: boolean | undefined;
let mockListClosable: boolean | undefined;
let mockFormClosable: boolean | undefined;
jest.mock('@/features/form/hooks/useFormDefinition', () => ({
  useFormDefinition: () => ({ data: { navigation_title: 'Créer une liste', fit_content: mockFormFit, closable: mockFormClosable } }),
}));
jest.mock('../hooks/useListDefinition', () => ({
  useListDefinition: () => ({ data: { title: 'Enregistrer dans une liste', fit_content: mockListFit, closable: mockListClosable } }),
}));

async function show(onDone = jest.fn(), onClose = jest.fn()) {
  await render(
    <QueryClientProvider client={new QueryClient()}>
      <I18nContext.Provider value={TEST_I18N}>
      <ListSheet visible list="offer.wishlist-picker" filter={{ offer: '7' }} onClose={onClose} onDone={onDone} testID="sheet" />
      </I18nContext.Provider>
    </QueryClientProvider>,
  );

  return { onDone, onClose };
}

/** Le formulaire redescend (décision 2026-12-01-couche-animee) : il ne reçoit plus les touchers, puis disparaît. */
async function formGone() {
  expect(screen.getByTestId('sheet-form-layer').props.pointerEvents).toBe('none');
  await waitFor(() => expect(screen.queryByTestId('served-form')).toBeNull());
}

async function press(testID: string) {
  await act(async () => {
    await fireEvent.press(screen.getByTestId(testID));
  });
}

describe('ListSheet : une liste servie dans un panneau (décision 2026-12-01-panneau-favoris-servi)', () => {
  beforeEach(() => {
    mockListProps.mockClear();
    mockListFit = undefined;
    mockFormFit = undefined;
    mockListClosable = undefined;
    mockFormClosable = undefined;
    hideToast();
    filterStore.setFilterValues('offer.wishlist-picker', {});
  });

  it('choisit les filtres, puis montre la liste sans cadre, titrée du titre servi', async () => {
    await show();

    expect(screen.getByTestId('served-list')).toHaveTextContent('offer.wishlist-picker');
    expect(mockListProps).toHaveBeenLastCalledWith(expect.objectContaining({ list: 'offer.wishlist-picker', bare: true }));
    expect(screen.getByTestId('sheet-heading')).toHaveTextContent('Enregistrer dans une liste');
    expect(screen.queryByTestId('served-form')).toBeNull();
  });

  it('le pied de page ouvre son formulaire dans un second panneau, par-dessus la liste qui reste derrière ; le fermer revient à la liste (décision 2026-12-01-formulaire-par-dessus-la-liste)', async () => {
    await show();

    await press('footer');

    expect(screen.getByTestId('served-form')).toHaveTextContent('offer.wishlist.create:7');
    expect(screen.getByTestId('sheet-form-heading')).toHaveTextContent('Créer une liste');
    // La liste reste affichée dans le premier panneau, avec son titre.
    expect(screen.getByTestId('served-list')).toBeTruthy();
    expect(screen.getByTestId('sheet-heading')).toHaveTextContent('Enregistrer dans une liste');

    await press('sheet-form-close');

    await formGone();
    expect(screen.getByTestId('served-list')).toBeTruthy();
  });

  it('une suite `back` du formulaire referme son panneau, avec son message', async () => {
    await show();
    await press('footer');

    await press('form-back');

    await formGone();
    expect(screen.getByTestId('served-list')).toBeTruthy();
    expect(currentToast()).toMatchObject({ message: 'Retour.' });
  });

  it('la suite `close`, d’une carte ou du formulaire, ferme tout avec son message', async () => {
    const { onDone } = await show();

    await press('card');
    expect(onDone).toHaveBeenLastCalledWith('Enregistrée dans « Été ».');
    expect(currentToast()).toMatchObject({ message: 'Enregistrée dans « Été ».' });

    await press('footer');
    await press('form-submit');
    expect(onDone).toHaveBeenLastCalledWith('Enregistrée dans la nouvelle liste.');
    await formGone();
  });

  it('la croix le ferme sans rien envoyer', async () => {
    const { onClose, onDone } = await show();

    await press('sheet-close');

    expect(onClose).toHaveBeenCalled();
    expect(onDone).not.toHaveBeenCalled();
  });

  it('chaque panneau à la hauteur qu’il sert : la liste à sa taille maximale par défaut, son formulaire à sa hauteur (décision 2026-12-01-panneau-hauteur-servie)', async () => {
    const fits = (testID: string) => StyleSheet.flatten(screen.getByTestId(testID).props.style).marginTop === 'auto';
    mockFormFit = true;
    await show();

    expect(fits('sheet')).toBe(false);
    expect(mockListProps).toHaveBeenLastCalledWith(expect.objectContaining({ fit: false }));

    await press('footer');
    expect(fits('sheet-form')).toBe(true);
    expect(fits('sheet')).toBe(false);
  });

  it('une liste qui sert `fit_content` : le panneau et la liste à la hauteur des cartes', async () => {
    mockListFit = true;
    await show();

    expect(StyleSheet.flatten(screen.getByTestId('sheet').props.style)).toMatchObject({ marginTop: 'auto' });
    expect(mockListProps).toHaveBeenLastCalledWith(expect.objectContaining({ fit: true }));
  });

  it('chaque panneau sa croix : la liste la garde, son formulaire sans croix n’en a pas (décision 2026-12-01-sans-croix-servi)', async () => {
    mockFormClosable = false;
    await show();

    await press('footer');

    expect(screen.getByTestId('sheet-close')).toBeTruthy();
    expect(screen.queryByTestId('sheet-form-close')).toBeNull();
  });

  it('un signalement envoyé depuis un drapeau laisse la liste ouverte, et la relit (décision web 2027-01-01-drapeau-par-texte)', async () => {
    const onDone = jest.fn();
    await show(onDone);
    await fireEvent.press(screen.getByTestId('flag'));
    await fireEvent.press(await screen.findByTestId('form-submit'));

    expect(onDone).not.toHaveBeenCalled();
    expect(mockReload).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('served-list')).toBeTruthy();
  });
});
