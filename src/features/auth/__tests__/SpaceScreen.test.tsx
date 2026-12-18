import { fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import { StyleSheet } from 'react-native';

import { TEST_I18N } from '@/shared/i18n/test-messages';
import { I18nContext } from '@/shared/i18n/I18nContext';

import { SpaceScreen } from '../screens/SpaceScreen';
import type { ProfileSubMenu } from '../types';

// L'onglet à l'icône du logo, après Recherche (demande du 2026-12-01) : le menu servi `space`.
jest.mock('@/shared/config', () => ({ API_URL: 'http://api.test' }));
jest.mock('react-native-safe-area-context', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');

  return { SafeAreaView: View, SafeAreaProvider: View, useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }) };
});
let mockMenu: ProfileSubMenu | undefined;
const mockRefetch = jest.fn();
const mockUseSubMenu = jest.fn((_menu: string) => ({ data: mockMenu, refetch: mockRefetch }));
jest.mock('../hooks/useProfileSubMenu', () => ({ useProfileSubMenu: (menu: string) => mockUseSubMenu(menu) }));
jest.mock('../hooks/useAuth', () => ({ useAuth: () => ({ user: { id: 1 } }) }));
// Le panneau d'un formulaire, testé à part : ici, le lien qu'il reçoit.
jest.mock('@/features/form/components/FormSheet', () => {
  const { Text } = jest.requireActual<typeof import('react-native')>('react-native');

  return { FormSheet: ({ link }: { link: string | null }) => (link === null ? null : <Text testID="space-form-sheet">{link}</Text>) };
});
jest.mock('expo-router', () => {
  const { useEffect } = jest.requireActual<typeof import('react')>('react');

  return {
    router: { back: jest.fn(), push: jest.fn(), canGoBack: () => true },
    useFocusEffect: (effect: () => void | (() => void)) => useEffect(effect, [effect]),
  };
});

async function show() {
  await render(
    <I18nContext.Provider value={TEST_I18N}>
      <SpaceScreen />
    </I18nContext.Provider>,
  );
}

describe('SpaceScreen', () => {
  beforeEach(() => jest.clearAllMocks());

  it('les liens servis du menu `space`, dans l’ordre ; un lien ouvre sa liste ; rechargés au retour', async () => {
    mockMenu = {
      title: 'Mon espace',
      data: [
        { key: 'bookings', label: 'Mes réservations', list: 'offer.bookings', icon: { ios: 'calendar', android: 'event' } },
        { key: 'favorites', label: 'Mes favoris', list: 'offer.wishlists', icon: { ios: 'heart', android: 'favorite' } },
        { key: 'offers', label: 'Mes offres', list: 'offer.mine', icon: { ios: 'building.2', android: 'apartment' } },
        { key: 'partners', label: 'Mes partenaires', list: 'partner.mine', icon: { ios: 'person.3', android: 'groups' } },
      ],
    };
    await show();

    expect(mockUseSubMenu).toHaveBeenCalledWith('space');
    expect(screen.getAllByTestId(/^profile-link-[a-z]+$/).map((link) => link.props.testID)).toEqual([
      'profile-link-bookings',
      'profile-link-favorites',
      'profile-link-offers',
      'profile-link-partners',
    ]);
    expect(mockRefetch).toHaveBeenCalled();
    await fireEvent.press(screen.getByTestId('profile-link-favorites'));
    expect(router.push).toHaveBeenCalledWith({ pathname: '/lists/[list]', params: { list: 'offer.wishlists' } });
  });

  it('un lien servi `form` + `opens_in: sheet` ouvre son formulaire dans un panneau (« Mes packs » sans pack)', async () => {
    mockMenu = { title: 'Mon espace', data: [{ key: 'my_packs', label: 'Mes packs', form: 'subscription.pack.choose_plan', opens_in: 'sheet', description: 'Aucun pack' }] };
    await show();

    expect(screen.queryByTestId('space-form-sheet')).toBeNull();
    await fireEvent.press(screen.getByTestId('profile-link-my_packs'));
    expect(screen.getByTestId('space-form-sheet')).toHaveTextContent('/profile/subscription.pack.choose_plan');
    expect(router.push).not.toHaveBeenCalled();
  });

  it('un indicateur tant que le menu n’est pas arrivé', async () => {
    mockMenu = undefined;
    await show();

    expect(screen.getByTestId('space-loading')).toBeTruthy();
  });

  it('servi `grouped` : un titre au-dessus de chaque groupe, une fois ; sans, aucun titre', async () => {
    const traveler = { key: 'traveler', label: 'Voyageur' };
    mockMenu = {
      title: 'Mon espace',
      grouped: true,
      data: [
        { key: 'bookings', label: 'Mes réservations', list: 'offer.bookings', group: traveler },
        { key: 'favorites', label: 'Mes favoris', list: 'offer.wishlists', group: traveler },
        { key: 'offers', label: 'Mes offres', list: 'offer.mine', group: { key: 'host', label: 'Hôte' } },
        { key: 'partners', label: 'Mes partenaires', list: 'partner.mine', group: { key: 'partner', label: 'Partenaires' } },
      ],
    };
    await show();

    expect(screen.getAllByTestId(/^profile-group-/).map((title) => title.props.children)).toEqual(['Voyageur', 'Hôte', 'Partenaires']);
    // Plus d'air entre deux groupes qu'au-dessus du premier (décision web 2026-12-18-reserves-app-espaces-et-galerie).
    const marginTop = (key: string) => StyleSheet.flatten(screen.getByTestId(`profile-group-${key}`).props.style).marginTop;
    expect(marginTop('host')).toBeGreaterThan(marginTop('traveler'));
    expect(marginTop('partner')).toBe(marginTop('host'));

    mockMenu = { ...mockMenu, grouped: false };
    await show();
    expect(screen.queryAllByTestId(/^profile-group-/)).toHaveLength(0);
  });
});
