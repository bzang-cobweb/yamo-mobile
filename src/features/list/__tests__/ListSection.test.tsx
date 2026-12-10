import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { I18nContext } from '@/shared/i18n/I18nContext';
import { TEST_I18N } from '@/shared/i18n/test-messages';

import { ListSection } from '../components/ListSection';
import type { ListSectionTab } from '../types';

jest.mock('@/shared/config', () => ({ API_URL: 'http://api.test' }));
jest.mock('expo-symbols', () => ({ SymbolView: () => null }));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));

// La liste, le calendrier et le cadre de page sont testés à part : ici, la barre qui les enchaîne.
jest.mock('@/features/auth/screens/ProfileListScreen', () => {
  const { Text } = jest.requireActual<typeof import('react-native')>('react-native');

  const { View } = jest.requireActual<typeof import('react-native')>('react-native');

  return {
    ProfileListScreen: ({ list, top }: { list: string; top?: React.ReactElement | null }) => (
      <View>
        {top}
        <Text testID="served-list">{list}</Text>
      </View>
    ),
  };
});
const mockCalendar = jest.fn();
jest.mock('@/features/offer/screens/OfferCalendarScreen', () => {
  const { Text } = jest.requireActual<typeof import('react-native')>('react-native');

  return {
    OfferCalendarScreen: (props: { endpoint?: string; embedded?: boolean }) => {
      mockCalendar(props);

      return <Text testID="served-calendar">calendar</Text>;
    },
  };
});
jest.mock('@/features/auth/screens/ProfileFormScreen', () => {
  const { Pressable, Text, View } = jest.requireActual<typeof import('react-native')>('react-native');
  // Le vrai empilement des retours, comme l'en-tête de la page : sa flèche exécute le dernier retour inscrit.
  const { BackStackProvider, useBack } = jest.requireActual<typeof import('@/shared/navigation/BackStack')>('@/shared/navigation/BackStack');
  function BackArrow() {
    const back = useBack();

    return <Pressable testID="shell-back" onPress={back} />;
  }

  return {
    ProfileScreenShell: ({ title, children }: { title: string; children: React.ReactNode }) => (
      <BackStackProvider>
        <View>
          <Text testID="shell-title">{title}</Text>
          <BackArrow />
          {children}
        </View>
      </BackStackProvider>
    ),
  };
});

const OFFERS: ListSectionTab = { key: 'offers', label: 'Mes offres', icon: { ios: 'building.2', android: 'apartment' }, list: 'offer.mine', filter: {} };
// « Messages » : les conversations de ses offres (décision 2026-12-09-contrat-sans-notifications).
const MESSAGES: ListSectionTab = {
  key: 'messages',
  label: 'Messages',
  icon: { ios: 'bubble.left.and.bubble.right', android: 'forum' },
  list: 'offer.messages',
  filter: {},
};
let mockTabs: ListSectionTab[] | undefined;
let mockPosition: 'top' | undefined;
const mockReload = jest.fn().mockResolvedValue(undefined);
jest.mock('../hooks/useListDefinition', () => ({
  useListDefinition: () => ({ data: { title: 'Mes offres', section_tabs: mockTabs, section_tabs_position: mockPosition }, reload: mockReload }),
}));
const mockSetFilterValues = jest.fn();
jest.mock('../utils/filters', () => ({ ...jest.requireActual('../utils/filters'), setFilterValues: (...args: unknown[]) => mockSetFilterValues(...args) }));
// L'écran est considéré comme affiché : l'effet de focus s'exécute au montage.
const mockRouterBack = jest.fn();
jest.mock('expo-router', () => {
  const { useEffect } = jest.requireActual<typeof import('react')>('react');

  return { useFocusEffect: (effect: () => void) => useEffect(effect, [effect]), router: { back: () => mockRouterBack() } };
});

async function show() {
  await render(
    <I18nContext.Provider value={TEST_I18N}>
      <ListSection list="offer.mine" />
    </I18nContext.Provider>,
  );
}

describe('ListSection : la barre du bas servie par une liste (décision 2026-12-02-barre-mes-offres)', () => {
  beforeEach(() => {
    mockReload.mockClear();
  });

  it('sans barre servie : la liste seule', async () => {
    mockTabs = undefined;
    await show();

    expect(screen.getByTestId('served-list')).toHaveTextContent('offer.mine');
    expect(screen.queryByTestId('list-section-bar')).toBeNull();
  });

  it('avec la barre : la liste d’abord, l’onglet ouvert marqué ; l’autre onglet montre ses messages, sur place', async () => {
    mockTabs = [OFFERS, MESSAGES];
    await show();

    expect(screen.getByTestId('served-list')).toHaveTextContent('offer.mine');
    expect(screen.getByTestId('list-section-tab-offers').props.accessibilityState).toMatchObject({ selected: true });
    expect(screen.getByTestId('list-section-tab-messages').props.accessibilityLabel).toBe('Messages');

    await act(async () => {
      await fireEvent.press(screen.getByTestId('list-section-tab-messages'));
    });

    expect(screen.getByTestId('served-list')).toHaveTextContent('offer.messages');
    expect(screen.getByTestId('list-section-tab-messages').props.accessibilityState).toMatchObject({ selected: true });

    await act(async () => {
      await fireEvent.press(screen.getByTestId('list-section-tab-offers'));
    });
    expect(screen.getByTestId('served-list')).toHaveTextContent('offer.mine');
  });

  it('le retour de l’en-tête d’un autre onglet ferme l’écran, vers « Mon espace » (décision 2026-12-06-retour-onglets-vers-mon-espace)', async () => {
    mockTabs = [OFFERS, { key: 'calendar', label: 'Calendrier', icon: { ios: 'calendar', android: 'event' }, screen: 'calendar', endpoint: '/v1/my-offers/calendar', filter: {} }];
    mockRouterBack.mockClear();
    await show();

    await act(async () => {
      await fireEvent.press(screen.getByTestId('list-section-tab-calendar'));
    });
    await act(async () => {
      await fireEvent.press(screen.getByTestId('shell-back'));
    });
    expect(mockRouterBack).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId('served-list')).toBeNull();
  });

  it('un écran que l’app ne connaît pas : son onglet n’est pas proposé (et sans second onglet, pas de barre)', async () => {
    mockTabs = [OFFERS, { ...MESSAGES, key: 'agenda', list: undefined, screen: 'agenda' }];
    await show();

    expect(screen.queryByTestId('list-section-bar')).toBeNull();
    expect(screen.getByTestId('served-list')).toBeTruthy();
  });

  it('un point sur l’icône quand le serveur annonce du non lu ; la barre se recharge à l’affichage et à chaque changement d’onglet (décision 2026-12-02-pastille-barre-mes-offres)', async () => {
    mockTabs = [OFFERS, { ...MESSAGES, dot: true }];
    await show();

    expect(screen.getByTestId('list-section-tab-messages-dot')).toBeTruthy();
    expect(screen.queryByTestId('list-section-tab-offers-dot')).toBeNull();
    expect(screen.getByTestId('list-section-tab-messages').props.accessibilityLabel).toBe('Messages, Non lue');
    expect(mockReload).toHaveBeenCalledTimes(1);

    await act(async () => {
      await fireEvent.press(screen.getByTestId('list-section-tab-messages'));
    });
    expect(mockReload).toHaveBeenCalledTimes(2);
  });

  it('l’onglet « Calendrier » montre le calendrier de toutes ses offres, à l’adresse servie (décision 2026-12-02-calendrier-mes-offres)', async () => {
    mockTabs = [OFFERS, { key: 'calendar', label: 'Calendrier', icon: { ios: 'calendar', android: 'event' }, screen: 'calendar', endpoint: '/v1/my-offers/calendar', filter: {} }, MESSAGES];
    await show();

    await act(async () => {
      await fireEvent.press(screen.getByTestId('list-section-tab-calendar'));
    });
    expect(screen.getByTestId('served-calendar')).toBeTruthy();
    expect(screen.getByTestId('shell-title')).toHaveTextContent('Calendrier');
    expect(mockCalendar).toHaveBeenLastCalledWith({ endpoint: '/v1/my-offers/calendar', embedded: true });
  });

  it('servis en haut : des boutons libellés au-dessus de la liste, sans barre en bas ; un onglet pose ses filtres servis', async () => {
    const role = { role: 'advertiser' };
    mockPosition = 'top';
    mockTabs = [
      { key: 'to_give', label: 'À donner', icon: { ios: 'star', android: 'star' }, list: 'offer.reviews.to_give', filter: role, dot: true },
      { key: 'given', label: 'Donnés', icon: { ios: 'square.and.pencil', android: 'rate_review' }, list: 'offer.reviews.given', filter: role },
      { key: 'received', label: 'Reçus', icon: { ios: 'tray.and.arrow.down', android: 'inbox' }, list: 'offer.reviews.received', filter: role },
    ];
    await render(
      <I18nContext.Provider value={TEST_I18N}>
        <ListSection list="offer.reviews.to_give" />
      </I18nContext.Provider>,
    );

    expect(screen.getByTestId('list-section-row')).toBeTruthy();
    expect(screen.queryByTestId('list-section-bar')).toBeNull();
    expect(screen.getByText('Donnés')).toBeTruthy();
    expect(screen.getByTestId('list-section-tab-to_give-dot')).toBeTruthy();

    await act(async () => fireEvent.press(screen.getByTestId('list-section-tab-given')));
    expect(mockSetFilterValues).toHaveBeenCalledWith('offer.reviews.given', role);
    expect(screen.getByTestId('served-list').props.children).toBe('offer.reviews.given');
    mockPosition = undefined;
  });
});
