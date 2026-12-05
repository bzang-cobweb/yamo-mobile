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

// La liste, l'écran des notifications et le cadre de page sont testés à part : ici, la barre qui les enchaîne.
jest.mock('@/features/auth/screens/ProfileListScreen', () => {
  const { Text } = jest.requireActual<typeof import('react-native')>('react-native');

  return { ProfileListScreen: ({ list }: { list: string }) => <Text testID="served-list">{list}</Text> };
});
const mockNotifications = jest.fn();
jest.mock('@/features/notification/screens/NotificationsScreen', () => {
  const { Text } = jest.requireActual<typeof import('react-native')>('react-native');

  return {
    NotificationsScreen: (props: { filtersName?: string; fixedFilter?: Record<string, string> }) => {
      mockNotifications(props);

      return <Text testID="served-notifications">notifications</Text>;
    },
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
const NOTIFICATIONS: ListSectionTab = {
  key: 'notifications',
  label: 'Notifications',
  icon: { ios: 'bell', android: 'notifications' },
  screen: 'notifications',
  filter: { my_offers: '1' },
};
let mockTabs: ListSectionTab[] | undefined;
const mockReload = jest.fn().mockResolvedValue(undefined);
jest.mock('../hooks/useListDefinition', () => ({
  useListDefinition: () => ({ data: { title: 'Mes offres', section_tabs: mockTabs }, reload: mockReload }),
}));
// L'écran est considéré comme affiché : l'effet de focus s'exécute au montage.
jest.mock('expo-router', () => {
  const { useEffect } = jest.requireActual<typeof import('react')>('react');

  return { useFocusEffect: (effect: () => void) => useEffect(effect, [effect]) };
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
    mockNotifications.mockClear();
    mockReload.mockClear();
  });

  it('sans barre servie : la liste seule', async () => {
    mockTabs = undefined;
    await show();

    expect(screen.getByTestId('served-list')).toHaveTextContent('offer.mine');
    expect(screen.queryByTestId('list-section-bar')).toBeNull();
  });

  it('avec la barre : la liste d’abord, l’onglet ouvert marqué ; l’autre onglet montre les notifications, filtre imposé, sur place', async () => {
    mockTabs = [OFFERS, NOTIFICATIONS];
    await show();

    expect(screen.getByTestId('served-list')).toHaveTextContent('offer.mine');
    expect(screen.getByTestId('list-section-tab-offers').props.accessibilityState).toMatchObject({ selected: true });
    expect(screen.getByTestId('list-section-tab-notifications').props.accessibilityLabel).toBe('Notifications');

    await act(async () => {
      await fireEvent.press(screen.getByTestId('list-section-tab-notifications'));
    });

    expect(screen.queryByTestId('served-list')).toBeNull();
    expect(screen.getByTestId('served-notifications')).toBeTruthy();
    expect(screen.getByTestId('shell-title')).toHaveTextContent('Notifications');
    // Ses propres filtres, pas ceux de l'onglet Notifications ; `my_offers` toujours appliqué.
    expect(mockNotifications).toHaveBeenLastCalledWith(expect.objectContaining({ filtersName: 'offer.mine:notifications', fixedFilter: { my_offers: '1' } }));
    expect(screen.getByTestId('list-section-tab-notifications').props.accessibilityState).toMatchObject({ selected: true });

    await act(async () => {
      await fireEvent.press(screen.getByTestId('list-section-tab-offers'));
    });
    expect(screen.getByTestId('served-list')).toBeTruthy();
  });

  it('le retour de l’en-tête d’un autre onglet revient à « Mes offres », pas à l’écran d’avant (décision 2026-12-05-retour-onglet-mes-offres)', async () => {
    mockTabs = [OFFERS, NOTIFICATIONS];
    await show();

    await act(async () => {
      await fireEvent.press(screen.getByTestId('list-section-tab-notifications'));
    });
    expect(screen.getByTestId('served-notifications')).toBeTruthy();

    await act(async () => {
      await fireEvent.press(screen.getByTestId('shell-back'));
    });
    expect(screen.getByTestId('served-list')).toHaveTextContent('offer.mine');
    expect(screen.getByTestId('list-section-tab-offers').props.accessibilityState).toMatchObject({ selected: true });
  });

  it('un écran que l’app ne connaît pas : son onglet n’est pas proposé (et sans second onglet, pas de barre)', async () => {
    mockTabs = [OFFERS, { ...NOTIFICATIONS, key: 'agenda', screen: 'agenda' }];
    await show();

    expect(screen.queryByTestId('list-section-bar')).toBeNull();
    expect(screen.getByTestId('served-list')).toBeTruthy();
  });

  it('un point sur l’icône quand le serveur annonce du non lu ; la barre se recharge à l’affichage et à chaque changement d’onglet (décision 2026-12-02-pastille-barre-mes-offres)', async () => {
    mockTabs = [OFFERS, { ...NOTIFICATIONS, dot: true }];
    await show();

    expect(screen.getByTestId('list-section-tab-notifications-dot')).toBeTruthy();
    expect(screen.queryByTestId('list-section-tab-offers-dot')).toBeNull();
    expect(screen.getByTestId('list-section-tab-notifications').props.accessibilityLabel).toBe('Notifications, Non lue');
    expect(mockReload).toHaveBeenCalledTimes(1);

    await act(async () => {
      await fireEvent.press(screen.getByTestId('list-section-tab-notifications'));
    });
    expect(mockReload).toHaveBeenCalledTimes(2);
  });

  it('l’onglet « Calendrier » montre le calendrier de toutes ses offres, à l’adresse servie (décision 2026-12-02-calendrier-mes-offres)', async () => {
    mockTabs = [OFFERS, { key: 'calendar', label: 'Calendrier', icon: { ios: 'calendar', android: 'event' }, screen: 'calendar', endpoint: '/v1/my-offers/calendar', filter: {} }, NOTIFICATIONS];
    await show();

    await act(async () => {
      await fireEvent.press(screen.getByTestId('list-section-tab-calendar'));
    });
    expect(screen.getByTestId('served-calendar')).toBeTruthy();
    expect(screen.getByTestId('shell-title')).toHaveTextContent('Calendrier');
    expect(mockCalendar).toHaveBeenLastCalledWith({ endpoint: '/v1/my-offers/calendar', embedded: true });
  });
});
