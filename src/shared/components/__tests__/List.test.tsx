import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet, Text } from 'react-native';

import { List, SEARCH_HEIGHT } from '../List';

jest.mock('@/shared/config', () => ({ API_URL: 'http://api.test' }));
const mockPost = jest.fn().mockResolvedValue(undefined);
jest.mock('@/shared/api/ApiClient', () => ({ apiClient: { post: (...args: unknown[]) => mockPost(...args) } }));

jest.mock('expo-symbols', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');

  return { SymbolView: (props: { testID?: string; name: unknown }) => <View testID={props.testID} {...{ symbol: props.name }} /> };
});

type Fruit = { code: string; name: string };

const FRUITS: Fruit[] = [
  { code: 'a', name: 'Abricot' },
  { code: 'b', name: 'Banane' },
];

async function renderList(props: Partial<Parameters<typeof List<Fruit>>[0]> = {}) {
  await render(
    <List<Fruit>
      testID="fruits"
      items={FRUITS}
      keyExtractor={(fruit) => fruit.code}
      renderItem={(fruit) => <Text>{fruit.name}</Text>}
      {...props}
    />,
  );
}

/** FlatList signale qu'on approche du bas. */
async function reachEnd() {
  await act(async () => {
    fireEvent(screen.getByTestId('fruits'), 'onEndReached', { distanceFromEnd: 10 });
  });
}

describe('List (données locales, sans API)', () => {
  it('affiche les items, l’en-tête, et rien de vide', async () => {
    await renderList({ header: <Text>Mes fruits</Text>, empty: 'Aucun fruit.' });

    expect(screen.getByText('Mes fruits')).toBeTruthy();
    expect(screen.getByText('Abricot')).toBeTruthy();
    expect(screen.getByText('Banane')).toBeTruthy();
    expect(screen.queryByTestId('fruits-empty')).toBeNull();
  });

  it('deux cartes séparées de 16 points (décision 2026-11-21-ecart-cartes)', async () => {
    await renderList();

    expect(StyleSheet.flatten(screen.getAllByTestId('list-separator')[0].props.style)).toMatchObject({ height: 16 });
  });

  it('vide : affiche le texte donné', async () => {
    await renderList({ items: [], empty: 'Aucun fruit.' });

    expect(screen.getByTestId('fruits-empty').props.children).toBe('Aucun fruit.');
  });

  it('en approchant du bas, demande la suite une seule fois à la fois', async () => {
    let finish: () => void = () => undefined;
    const onLoadMore = jest.fn(() => new Promise<void>((resolve) => (finish = resolve)));
    await renderList({ hasMore: true, onLoadMore });

    await reachEnd();
    await reachEnd();
    expect(onLoadMore).toHaveBeenCalledTimes(1);

    await act(async () => finish());
    await reachEnd();
    expect(onLoadMore).toHaveBeenCalledTimes(2);
  });

  it('ne demande rien quand il n’y a plus rien, ou pendant un chargement', async () => {
    const onLoadMore = jest.fn();
    await renderList({ hasMore: false, onLoadMore });
    await reachEnd();

    await renderList({ hasMore: true, loadingMore: true, onLoadMore, loadingMoreLabel: 'Chargement…' });
    await reachEnd();

    expect(onLoadMore).not.toHaveBeenCalled();
    expect(screen.getByTestId('fruits-loading-more').props.accessibilityLabel).toBe('Chargement…');
  });

  it('un chargement en échec n’empêche pas de redemander la suite', async () => {
    const onLoadMore = jest.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValue(undefined);
    await renderList({ hasMore: true, onLoadMore });

    await reachEnd();
    await reachEnd();

    expect(onLoadMore).toHaveBeenCalledTimes(2);
  });

  it('tirer vers le bas recharge', async () => {
    const onRefresh = jest.fn();
    await renderList({ onRefresh, refreshing: false });

    await act(async () => {
      fireEvent(screen.getByTestId('fruits'), 'onRefresh');
    });

    expect(onRefresh).toHaveBeenCalled();
  });

  it('avec search : un champ au-dessus de la liste, qui rend la saisie', async () => {
    const onChange = jest.fn();
    await renderList({ search: { value: 'ab', onChange, placeholder: 'Chercher un fruit…' } });

    const field = screen.getByTestId('fruits-search');
    expect(field.props.value).toBe('ab');
    expect(field.props.placeholder).toBe('Chercher un fruit…');
    await fireEvent.changeText(field, 'abr');

    expect(onChange).toHaveBeenCalledWith('abr');
    expect(screen.getByTestId('fruits-search-icon').props.symbol).toEqual(expect.objectContaining({ ios: 'magnifyingglass' }));
    // Le champ n'est pas dans la zone qui défile : il vient avant la liste, pas dans son en-tête.
    expect(screen.getAllByTestId(/^fruits(-search)?$/).map((node) => node.props.testID)).toEqual(['fruits-search', 'fruits']);
  });

  it('la barre de recherche, plus grande : 48 de haut au moins, texte en 17 (décision 2026-11-21-recherche-plus-grande)', async () => {
    await renderList({ search: { value: '', onChange: jest.fn(), placeholder: 'Chercher…' } });

    expect(StyleSheet.flatten(screen.getByTestId('fruits-search').props.style).fontSize).toBe(17);
    expect(SEARCH_HEIGHT).toBe(48);
  });

  it('sans search : pas de champ', async () => {
    await renderList();

    expect(screen.queryByTestId('fruits-search')).toBeNull();
  });

  it('avec create : un lien fixe, avec son libellé, aligné à droite, qui appelle onPress', async () => {
    const onPress = jest.fn();
    await renderList({ create: { label: 'Ajouter un fruit', onPress } });

    const link = screen.getByTestId('fruits-create');
    expect(screen.getByText('Ajouter un fruit')).toBeTruthy();
    expect(StyleSheet.flatten(link.props.style)).toEqual(expect.objectContaining({ alignSelf: 'flex-end' }));
    await fireEvent.press(link);

    expect(onPress).toHaveBeenCalledTimes(1);
    // Hors de la partie qui défile : avant la liste, pas dans son en-tête.
    expect(screen.getAllByTestId(/^fruits(-create)?$/).map((node) => node.props.testID)).toEqual(['fruits-create', 'fruits']);
  });

  it('avec filter : un lien à droite, avec un badge du nombre de filtres actifs, absent à zéro', async () => {
    const onPress = jest.fn();
    await renderList({ search: { value: '', onChange: jest.fn(), placeholder: 'Chercher…' }, filter: { label: 'Filtres', count: 2, onPress } });

    expect(screen.getByTestId('fruits-filter-badge')).toHaveTextContent('2');
    expect(screen.getByTestId('fruits-filter').props.accessibilityLabel).toBe('Filtres (2)');
    expect(StyleSheet.flatten(screen.getByTestId('fruits-filter').props.style)).toEqual(expect.objectContaining({ alignSelf: 'flex-end' }));
    await fireEvent.press(screen.getByTestId('fruits-filter'));
    expect(onPress).toHaveBeenCalled();

    await renderList({ filter: { label: 'Filtres', count: 0, onPress } });
    expect(screen.queryByTestId('fruits-filter-badge')).toBeNull();
  });

  it('la recherche, sur toute la ligne, vient avant le lien de création', async () => {
    await renderList({
      search: { value: '', onChange: jest.fn(), placeholder: 'Chercher…' },
      create: { label: 'Ajouter', onPress: jest.fn() },
    });

    expect(screen.getAllByTestId(/^fruits(-search|-create)?$/).map((node) => node.props.testID)).toEqual(['fruits-search', 'fruits-create', 'fruits']);
    expect(StyleSheet.flatten(screen.getByTestId('fruits-bar').props.style).flexDirection).not.toBe('row');
  });

  // Décision web 2026-12-20-vues-reelles : la recherche signale ses cartes vues, comme les carrousels.
  it('une liste servie avec `seen` signale les cartes restées à l\u2019écran', async () => {
    jest.useFakeTimers();
    await renderList({ items: [{ code: '7', name: 'Abricot' }, { code: '8', name: 'Banane' }], seen: { endpoint: '/v1/offers/views', zone: 'search' } });
    await act(async () => {
      screen.getByTestId('fruits').props.onViewableItemsChanged({ viewableItems: [{ key: '7', isViewable: true, index: 0, item: null }], changed: [] });
    });
    await act(async () => {
      jest.advanceTimersByTime(3000);
    });

    expect(mockPost).toHaveBeenCalledWith('/v1/offers/views', { zone: 'search', ids: [7] });
    jest.useRealTimers();
  });
});
