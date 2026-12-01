import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Alert } from 'react-native';

import { I18nContext } from '@/shared/i18n/I18nContext';
import { TEST_I18N } from '@/shared/i18n/test-messages';

import { FavoriteHeart } from '../components/FavoriteHeart';
import { currentToast, hideToast } from '@/shared/components/Toast';

jest.mock('@/shared/config', () => ({ API_URL: 'http://api.test' }));
const mockRequest = jest.fn();
jest.mock('@/shared/api/ApiClient', () => ({ apiClient: { request: (...args: unknown[]) => mockRequest(...args) } }));
jest.mock('expo-symbols', () => ({ SymbolView: () => null }));
jest.mock('react-native-safe-area-context', () => ({
  SafeAreaProvider: ({ children }: { children: React.ReactNode }) => children,
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));

// Le panneau de la liste servie est testé à part (`ListSheet.test.tsx`) : ici, ce que le cœur lui donne.
const mockSheet = jest.fn();
jest.mock('../components/ListSheet', () => {
  const { Pressable, View } = jest.requireActual<typeof import('react-native')>('react-native');

  return {
    ListSheet: (props: { visible: boolean; list: string; filter?: Record<string, string>; onDone: (message: string) => void; testID?: string }) => {
      mockSheet(props);

      return props.visible ? (
        <View testID={props.testID}>
          <Pressable testID={`${props.testID}-done`} onPress={() => props.onDone('Enregistrée dans « Été ».')} />
        </View>
      ) : null;
    },
  };
});

/** Un cœur servi : son retrait et sa liste « Enregistrer dans une liste » (décisions 2026-12-01-coeur-retrait-servi et 2026-12-01-panneau-favoris-servi). */
const FAVORITE = {
  active: false,
  remove: { method: 'DELETE', endpoint: '/v1/offers/7/favorite', destructive: false, success: { action: 'stay', message: '' } },
  list: 'offer.wishlist-picker',
  filter: { offer: '7' },
};

async function show(favorite: typeof FAVORITE = FAVORITE) {
  await render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { gcTime: Infinity, retry: false } } })}>
      <I18nContext.Provider value={TEST_I18N}>
        <FavoriteHeart favorite={favorite} testID="heart" />
      </I18nContext.Provider>
    </QueryClientProvider>,
  );
}

async function press(testID: string) {
  await act(async () => {
    await fireEvent.press(screen.getByTestId(testID));
  });
}

describe('FavoriteHeart (décisions 2026-11-19-contrat-vedette-favoris, 2026-12-01-panneau-favoris-servi et 2026-12-01-coeur-retrait-servi)', () => {
  beforeEach(() => {
    jest.restoreAllMocks();
    mockSheet.mockClear();
    mockRequest.mockReset();
    hideToast();
  });

  it('vide : le toucher ouvre la liste servie dans un panneau, pour cette offre ; rangée, le panneau se ferme et le cœur se remplit', async () => {
    await show();

    expect(screen.getByTestId('heart').props.accessibilityLabel).toBe('Ajouter aux favoris');
    expect(screen.queryByTestId('heart-panel')).toBeNull();
    await press('heart');

    expect(screen.getByTestId('heart-panel')).toBeTruthy();
    expect(mockSheet).toHaveBeenLastCalledWith(expect.objectContaining({ visible: true, list: 'offer.wishlist-picker', filter: { offer: '7' }, keepTouches: true }));
    expect(mockRequest).not.toHaveBeenCalled();

    await press('heart-panel-done');

    expect(screen.queryByTestId('heart-panel')).toBeNull();
    expect(screen.getByTestId('heart').props.accessibilityLabel).toBe('Retirer des favoris');
  });

  it('plein : le toucher envoie le retrait servi, aussitôt, sans message', async () => {
    mockRequest.mockResolvedValue(undefined);
    await show({ ...FAVORITE, active: true });

    await press('heart');

    expect(mockRequest).toHaveBeenCalledWith('/v1/offers/7/favorite', { method: 'DELETE', body: {} });
    expect(screen.queryByTestId('heart-panel')).toBeNull();
    expect(screen.getByTestId('heart').props.accessibilityLabel).toBe('Ajouter aux favoris');
    expect(currentToast()).toBeNull();
  });

  it('en cas d’échec du retrait, il revient à son état et un message s’affiche', async () => {
    mockRequest.mockRejectedValue(new Error('offline'));
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    await show({ ...FAVORITE, active: true });

    await press('heart');

    expect(screen.getByTestId('heart').props.accessibilityLabel).toBe('Retirer des favoris');
    expect(alert).toHaveBeenCalledWith('Une erreur est survenue. Réessayez.');
  });

  it('un retrait que l’app ne sait pas exécuter n’est pas envoyé', async () => {
    jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    await show({ ...FAVORITE, active: true, remove: { ...FAVORITE.remove, endpoint: 'https://evil.test/x' } });

    await press('heart');

    expect(mockRequest).not.toHaveBeenCalled();
    expect(screen.getByTestId('heart').props.accessibilityLabel).toBe('Retirer des favoris');
  });
});
