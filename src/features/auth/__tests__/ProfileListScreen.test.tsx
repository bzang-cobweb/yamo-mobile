import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, renderHook, screen, waitFor, within } from '@testing-library/react-native';
import { router } from 'expo-router';
import { useEffect, useState, type ComponentProps } from 'react';
import { StyleSheet } from 'react-native';
import { Alert, type AlertButton } from 'react-native';

import type { FormFieldDefinition } from '@/features/form/types';
import type { ListDefinition, ListItem } from '@/features/list/types';
import * as filterStore from '@/features/list/utils/filters';
import * as formDefinition from '@/features/form/hooks/useFormDefinition';
import { TEST_I18N } from '@/shared/i18n/test-messages';
import { I18nContext } from '@/shared/i18n/I18nContext';

import { AuthContext } from '../context/AuthContext';
import { CodeScreen } from '../screens/CodeScreen';
import { ProfileListScreen } from '../screens/ProfileListScreen';
import { verificationService } from '../services/VerificationService';
import type { AuthContextValue } from '../types';
import { TONE_COLORS } from '@/shared/components/StatusTag';
import { currentToast, hideToast } from '@/shared/components/Toast';

import { isCodePageOpen, settleCodePage } from '../utils/code-page';
import { SuccessHandlersContext } from '../utils/after-success';
import { backWithNotice } from '../utils/profile-notice';

jest.mock('@/shared/config', () => ({ API_URL: 'http://api.test' }));
jest.mock('expo-symbols', () => ({ SymbolView: () => null }));
jest.mock('expo-image', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');

  return { Image: View };
});
jest.mock('react-native-safe-area-context', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');

  return { SafeAreaView: View, SafeAreaProvider: View, useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }) };
});

// L'écran est considéré comme affiché : l'effet de focus s'exécute au montage.
// Le cœur lui-même est testé à part ; ici, sa place sur la photo.
jest.mock('@/features/list/components/FavoriteHeart', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');

  return { FavoriteHeart: ({ testID }: { testID?: string }) => <View testID={testID} /> };
});
// Le panneau d'une liste servie : son contenu est testé à part (`ListSheet.test`) ; ici, son ouverture.
jest.mock('@/features/list/components/ListSheet', () => {
  const { Pressable, Text } = jest.requireActual<typeof import('react-native')>('react-native');

  return {
    ListSheet: ({ list, filter, onClose, testID }: { list: string; filter?: Record<string, string>; onClose: () => void; testID?: string }) => (
      <Pressable testID={testID} onPress={onClose}>
        <Text>{`${list}:${JSON.stringify(filter ?? {})}`}</Text>
      </Pressable>
    ),
  };
});
// Les panneaux d'action : leur contenu est testé à part ; ici, leur ouverture.
jest.mock('@/features/list/components/ActionPanel', () => {
  const { Text } = jest.requireActual<typeof import('react-native')>('react-native');

  return {
    ActionPanel: ({ name, record }: { name: string; record: string }) => <Text testID="action-panel">{`${name}:${record}`}</Text>,
    knowsPanel: (name: string) => ['partner.statistics', 'offer.reviews', 'form'].includes(name),
    fitsPanel: (name: string) => name === 'form',
  };
});
jest.mock('expo-router', () => {
  const { useEffect } = jest.requireActual<typeof import('react')>('react');

  return {
    router: { back: jest.fn(), push: jest.fn(), navigate: jest.fn(), dismissTo: jest.fn(), canGoBack: () => true },
    useNavigation: () => ({ getState: () => ({ index: 0 }), push: (screen: string) => jest.requireMock<typeof import('expo-router')>('expo-router').router.push(`/forms/${screen}`), getParent: () => ({ canGoBack: () => true, goBack: () => jest.requireMock<typeof import('expo-router')>('expo-router').router.back() }) }),
    useFocusEffect: (effect: () => void | (() => void)) => useEffect(effect, [effect]),
    useRootNavigationState: () => undefined,
    useNavigationContainerRef: () => ({ getRootState: () => undefined, dispatch: jest.fn() }),
  };
});

// La page du code d'une action (décision 2026-11-28-app-page-du-code) : le formulaire `auth.code` remplacé par
// un bouton qui envoie un code fixe, et qui montre le défi demandé ; la vérification simulée.
jest.mock('@/features/form/components/FormLoader', () => {
  const { Pressable, Text } = jest.requireActual<typeof import('react-native')>('react-native');

  return {
    FormLoader: ({ name, params, onSubmit }: { name: string; params?: Record<string, string>; onSubmit: (values: Record<string, string>) => Promise<void> }) => (
      <Pressable testID={`submit-${name}`} onPress={() => onSubmit({ code: '123456' }).catch(() => undefined)}>
        <Text testID={`params-${name}`}>{params?.challenge ?? ''}</Text>
      </Pressable>
    ),
  };
});
jest.mock('../services/VerificationService', () => ({ verificationService: { verify: jest.fn() } }));
jest.mock('../utils/device-name', () => ({ deviceName: () => 'iPhone' }));

const mockRequest = jest.fn();
jest.mock('@/shared/api/ApiClient', () => ({ apiClient: { request: (...args: unknown[]) => mockRequest(...args) } }));

let mockList: ListDefinition | undefined;
let mockPaging = { hasNextPage: false, isFetchingNextPage: false };
const mockRefetch = jest.fn().mockResolvedValue(undefined);
const mockReload = jest.fn().mockResolvedValue(undefined);
const mockFetchNextPage = jest.fn().mockResolvedValue(undefined);
const mockHookCalls: [string, string | undefined][] = [];
jest.mock('@/features/list/hooks/useListDefinition', () => ({
  useListDefinition: (name: string, search?: string) => (mockHookCalls.push([name, search]), {
    data: mockList,
    isPending: mockList === undefined,
    isError: false,
    refetch: mockRefetch,
    reload: mockReload,
    fetchNextPage: mockFetchNextPage,
    ...mockPaging,
  }),
}));

/** Les recherches demandées à la liste, dans l'ordre, sans répétition. */
function searches() {
  return mockHookCalls.map(([, search]) => search).filter((search, index, all) => index === 0 || search !== all[index - 1]);
}

/** Une liste que l'app ne connaît pas : tout vient de sa définition. */
function item(id: string, overrides: Partial<ListItem> = {}): ListItem {
  return {
    id,
    title: `Carte ${id}`,
    subtitle: 'Expire en 2030',
    image: null,
    rating: null,
    highlight: null,
    // Servi comme le serveur : sa modale (décision web 2026-12-19-sans-indication-une-page).
    edit: { form: 'payments.card', record: id, opens_in: 'modal' },
    delete: {
      label: 'Retirer',
      confirm: 'Retirer cette carte ?',
      method: 'DELETE',
      endpoint: `/v1/payments/cards/${id}`,
      destructive: true,
      success: { action: 'back', message: 'Carte retirée.' },
    },
    ...overrides,
  };
}

function list(items: ListItem[], overrides: Partial<ListDefinition> = {}): ListDefinition {
  return {
    name: 'payments.cards',
    title: 'Mes cartes',
    empty: 'Aucune carte.',
    create: { label: 'Ajouter une carte', form: 'payments.card', opens_in: 'modal' },
    search: null,
    next_cursor: null,
    items,
    ...overrides,
  };
}

const mockSetUser = jest.fn();

/** La page du code (`/forms/code`), par-dessus la liste : montée par `router.push`, démontée par `router.back`. */
function CodeRoute() {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    jest.mocked(router.push).mockImplementation((href) => {
      if (href === '/forms/code') {
        setOpen(true);
      }
    });
    jest.mocked(router.back).mockImplementation(() => setOpen(false));
  }, []);

  return open ? <CodeScreen /> : null;
}

async function renderScreen(props: Partial<ComponentProps<typeof ProfileListScreen>> = {}) {
  const auth = { t: TEST_I18N.t, setUser: mockSetUser };
  // Un panneau de formulaire oublie le formulaire envoyé : il lui faut le client de requêtes.
  await render(
    <QueryClientProvider client={new QueryClient()}>
      <I18nContext.Provider value={TEST_I18N}>
        <AuthContext.Provider value={auth as unknown as AuthContextValue}>
          <ProfileListScreen list="payments.cards" {...props} />
          {/* La route de la page du code. */}
          <CodeRoute />
        </AuthContext.Provider>
      </I18nContext.Provider>
    </QueryClientProvider>,
  );
}

/** Confirme la question de retrait : le bouton destructif de l'alerte est pressé. */
function confirmAlert() {
  const alert = jest.spyOn(Alert, 'alert').mockImplementation((_title, _message, buttons?: AlertButton[]) => {
    buttons?.find((button) => button.style === 'destructive')?.onPress?.();
  });

  return alert;
}

describe('ProfileListScreen (toute liste du profil, sans la connaître d’avance)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    hideToast();
    mockList = list([item('7'), item('8', { subtitle: null })]);
    mockPaging = { hasNextPage: false, isFetchingNextPage: false };
    mockHookCalls.length = 0;
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('affiche le titre dans l’en-tête, les items et le lien de création', async () => {
    await renderScreen();

    expect(screen.getByText('Mes cartes')).toBeTruthy();
    expect(screen.getByText('Carte 7')).toBeTruthy();
    expect(screen.getByText('Expire en 2030')).toBeTruthy();
    expect(screen.getByText('Carte 8')).toBeTruthy();
    expect(screen.getByText('Ajouter une carte')).toBeTruthy();
    expect(screen.queryByTestId('profile-list-empty')).toBeNull();
  });

  it('un item avec photo l’affiche au-dessus de son titre ; sans photo, rien', async () => {
    mockList = list([item('7', { image: 'https://api.test/storage/7.jpg' }), item('8')]);
    await renderScreen();

    expect(screen.getByTestId('profile-list-item-7-photo').props.source).toEqual({ uri: 'https://api.test/storage/7.jpg' });
    expect(screen.queryByTestId('profile-list-item-8-photo')).toBeNull();
  });

  it('« Retirer » à la fin de la carte, à droite, avec ou sans photo', async () => {
    // Décisions 2026-11-19-nuit-retirer-sous-image et 2026-11-21-retirer-en-fin-de-carte.
    mockList = list([item('7', { image: 'https://api.test/storage/7.jpg' }), item('8'), item('9', { delete: null, edit: null })]);
    await renderScreen();

    for (const id of ['7']) {
      expect(StyleSheet.flatten(screen.getByTestId(`profile-list-row-${id}`).props.style).flexDirection).toBe('column');
      expect(StyleSheet.flatten(screen.getByTestId(`profile-list-actions-${id}`).props.style)).toMatchObject({ justifyContent: 'flex-end' });
      expect(screen.getByTestId(`profile-list-delete-${id}`)).toBeTruthy();
    }
    // Sans « Retirer », ni photo, ni formulaire : sur une ligne, sans ligne d'actions.
    expect(StyleSheet.flatten(screen.getByTestId('profile-list-row-9').props.style).flexDirection).toBe('row');
    expect(screen.queryByTestId('profile-list-actions-9')).toBeNull();
  });

  it('plus de deux boutons passent sous le texte ; deux restent à côté (décision 2026-11-29-cartes-boutons-sous-le-texte)', async () => {
    const button = (label: string) => ({ label, style: 'default', confirm: null, submission: null, form: null, link: null });
    mockList = list([
      item('7', { edit: null, delete: null, actions: [button('Rendre principal'), button('Vérifier'), button('Supprimer')] }),
      item('8', { edit: null, delete: null, actions: [button('Changer'), button('Vérifier')] }),
    ]);
    await renderScreen();

    expect(StyleSheet.flatten(screen.getByTestId('profile-list-row-7').props.style).flexDirection).toBe('column');
    expect(screen.getByText('Carte 7')).toBeTruthy();
    expect(StyleSheet.flatten(screen.getByTestId('profile-list-action-7-buttons').props.style)).toMatchObject({ flexWrap: 'wrap', justifyContent: 'flex-end' });
    expect(StyleSheet.flatten(screen.getByTestId('profile-list-row-8').props.style).flexDirection).toBe('row');
  });

  it('les compteurs sans ton : pour information, sans lien, à droite, sur un vert doux (décision 2026-11-22-compteurs-non-lus-info)', async () => {
    const pending = { label: '2 demandes en attente', list: 'notifications', filter: { type: 'booking', status: 'pending', offer: '7' }, link: '/notifications' };
    const unread = { label: '1 notification non lue', list: 'notifications', filter: { ...pending.filter, unread: 'yes' }, link: '/notifications' };
    mockList = list([item('7', { counter: pending, counters: [pending, unread] })]);
    await renderScreen();

    expect(screen.getByTestId('profile-list-counter-7')).toHaveTextContent('2 demandes en attente');
    expect(screen.getByTestId('profile-list-counter-7-1')).toHaveTextContent('1 notification non lue');
    expect(screen.queryByRole('link', { name: '1 notification non lue' })).toBeNull();
    expect(StyleSheet.flatten(screen.getByTestId('profile-list-counter-7').props.style).backgroundColor).toBe('#E3F4EA');
    expect(StyleSheet.flatten(screen.getByTestId('profile-list-counters-7').props.style).justifyContent).toBe('flex-end');
    // Détachés du contenu (décision 2026-11-27-pastilles-espace-contenu).
    expect(StyleSheet.flatten(screen.getByTestId('profile-list-counters-7').props.style).marginTop).toBe(8);
    await fireEvent.press(screen.getByTestId('profile-list-counter-7-1'));
    expect(router.navigate).not.toHaveBeenCalled();
    expect(router.push).not.toHaveBeenCalled();
  });

  it('image à côté : les vues et les clics sous le slogan, les compteurs sur la ligne du bas (décisions 2026-12-03-pastilles-ligne-du-bas et 2026-12-05-vues-clics-sous-le-slogan)', async () => {
    const unread = { label: '2 messages non lus', list: 'notifications', filter: {} };
    mockList = list([item('7', {
      subtitle: 'Ndolo l’amour',
      image: 'https://example.test/logo.png', image_layout: 'side', edit: null, delete: null, counters: [unread],
      views: { count: 63, label: '63 vues', beside_rating: true }, clicks: { count: 0, label: '0 clic', beside_rating: true },
    })]);
    await renderScreen();

    // Dans la colonne de droite, sous le slogan : les vues puis les clics.
    const body = screen.getByTestId('profile-list-body-7');
    const stats = within(body).getByTestId('profile-list-side-stats-7');
    expect(within(stats).getAllByTestId(/^profile-list-(views|clicks)-7$/).map((node) => node.props.testID)).toEqual(['profile-list-views-7', 'profile-list-clicks-7']);
    expect(within(body).getAllByText(/Ndolo l’amour|63/).map((node) => node.props.children)[0]).toBe('Ndolo l’amour');
    // Les compteurs, sur la ligne du bas, sous l'image et le texte, sans les vues ni les clics.
    expect(StyleSheet.flatten(screen.getByTestId('profile-list-row-7').props.style).flexDirection).toBe('column');
    const bottom = screen.getByTestId('profile-list-side-bottom-7');
    expect(within(bottom).getByTestId('profile-list-counter-7')).toHaveTextContent('2 messages non lus');
    expect(within(bottom).queryByTestId('profile-list-views-7')).toBeNull();
  });

  it('image à côté, sans compteur : pas de ligne du bas (décision 2026-12-05-vues-clics-sous-le-slogan)', async () => {
    mockList = list([item('7', {
      image: 'https://example.test/logo.png', image_layout: 'side', edit: null, delete: null,
      views: { count: 63, label: '63 vues', beside_rating: true }, clicks: { count: 0, label: '0 clic', beside_rating: true },
    })]);
    await renderScreen();

    expect(screen.queryByTestId('profile-list-side-bottom-7')).toBeNull();
    expect(within(screen.getByTestId('profile-list-body-7')).getByTestId('profile-list-clicks-7')).toBeTruthy();
  });

  it('sans photo : la pastille des demandes en attente sous le titre, pour information (décision 2026-11-21-pastille-sans-lien)', async () => {
    const pending = { label: '2 demandes en attente', list: 'notifications', filter: { type: 'booking', status: 'pending', offer: '7' }, link: '/notifications', tone: 'warning' };
    const unread = { label: '1 notification non lue', list: 'notifications', filter: { ...pending.filter, unread: 'yes' }, link: '/notifications' };
    mockList = list([item('7', { counter: pending, counters: [pending, unread] })]);
    await renderScreen();

    // Une pastille orange, pas un lien.
    const badge = screen.getByTestId('profile-list-badge-7');
    expect(badge).toHaveTextContent('2 demandes en attente');
    expect(StyleSheet.flatten(badge.props.style).backgroundColor).toBe(TONE_COLORS.warning);
    expect(screen.queryByRole('link', { name: '2 demandes en attente' })).toBeNull();
    // Le compteur sans ton, en bas, pour information.
    expect(screen.getByTestId('profile-list-counter-7')).toHaveTextContent('1 notification non lue');
  });

  it('avec une photo : la pastille des demandes en attente à la place du statut, sans lien (décisions 2026-11-21-pastille-sur-la-photo et 2026-11-21-pastille-sans-lien)', async () => {
    const pending = { label: '2 demandes en attente', list: 'notifications', filter: { type: 'booking', status: 'pending', offer: '7' }, link: '/notifications', tone: 'warning' };
    const tag = { label: 'Publiée', tone: 'success', on_image: true };
    mockList = list([
      item('7', { image: 'https://api.test/storage/7.jpg', tag, counter: pending, counters: [pending] }),
      item('8', { image: 'https://api.test/storage/8.jpg', tag }),
    ]);
    await renderScreen();

    // Sur la photo, à la place de « Publiée » ; ni sous le titre, ni lien.
    expect(screen.getByTestId('profile-list-item-7-status')).toHaveTextContent('2 demandes en attente');
    expect(screen.queryByTestId('profile-list-badge-7')).toBeNull();
    expect(screen.queryByTestId('profile-list-counter-7')).toBeNull();
    expect(screen.queryByRole('link', { name: '2 demandes en attente' })).toBeNull();
    // Sans demande en attente : le statut.
    expect(screen.getByTestId('profile-list-item-8-status')).toHaveTextContent('Publiée');
  });

  it('« Mes réservations » : à droite des étoiles, un œil vers la fiche de l’offre ; les étoiles ouvrent ses avis dans un panneau (décision 2026-11-27-reservations-oeil-voir)', async () => {
    mockList = list([
      item('7', {
        link: '/notifications/0b6f2c1e-4d3a-4f5b-9c8d-7e6f5a4b3c2d',
        rating: { average: 4.5, count: 3 },
        view_link: '/offers/9',
        rating_panel: { label: 'Avis', panel: { name: 'offer.reviews', record: '9' } },
      }),
      item('8', { link: '/notifications/1c7a3d2f-5e4b-4a6c-8d9e-8f7a6b5c4d3e', rating: { average: 4, count: 1 } }),
    ]);
    await renderScreen();

    // Sur la ligne des étoiles, après elles.
    expect(screen.getAllByTestId(/^profile-list-(item-7-rating|view-icon-7)$/).map((node) => node.props.testID)).toEqual(['profile-list-item-7-rating', 'profile-list-view-icon-7']);
    expect(screen.getByTestId('profile-list-view-icon-7').props.accessibilityLabel).toBe('Voir Carte 7');
    // L'œil : la fiche de l'offre, pas la page de la demande.
    await fireEvent.press(screen.getByTestId('profile-list-view-icon-7'));
    expect(router.push).toHaveBeenLastCalledWith('/offers/9');
    // Les étoiles : les avis de l'offre, dans un panneau titré « Avis ».
    await fireEvent.press(screen.getByTestId('profile-list-item-7-rating'));
    expect(screen.getByTestId('profile-list-panel-header')).toHaveTextContent('Avis');
    expect(screen.getByTestId('action-panel')).toHaveTextContent('offer.reviews:9');
    await fireEvent.press(screen.getByTestId('profile-list-panel-close'));
    // Sans œil ni panneau : rien ; ses étoiles ne s'ouvrent pas.
    expect(screen.queryByTestId('profile-list-view-icon-8')).toBeNull();
    await fireEvent.press(screen.getByTestId('profile-list-item-8-rating'));
    expect(screen.queryByTestId('action-panel')).toBeNull();
  });

  it('une action qui ouvre un panneau : à taille maximale, titré de son libellé ; un panneau inconnu n’ouvre rien (décision 2026-11-27-action-panneau)', async () => {
    mockList = {
      ...list([
        item('7', {
          actions: [
            { label: 'Statistiques', style: 'default', confirm: null, submission: null, form: null, link: null, panel: { name: 'partner.statistics', record: '7' } },
            { label: 'Autre', style: 'default', confirm: null, submission: null, form: null, link: null, panel: { name: 'inconnu', record: '7' } },
          ],
        }),
      ]),
      menu: true,
    };
    await renderScreen();

    await fireEvent.press(screen.getByTestId('profile-list-menu-7-toggle'));
    await fireEvent.press(screen.getByTestId('profile-list-menu-7-action-0'));
    expect(screen.getByTestId('profile-list-panel-header')).toHaveTextContent('Statistiques');
    expect(screen.getByTestId('action-panel')).toHaveTextContent('partner.statistics:7');
    expect(StyleSheet.flatten(screen.getByTestId('profile-list-panel').props.style).flex).toBe(1);
    expect(router.push).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByTestId('profile-list-panel-close'));
    expect(screen.queryByTestId('action-panel')).toBeNull();

    await fireEvent.press(screen.getByTestId('profile-list-menu-7-toggle'));
    await fireEvent.press(screen.getByTestId('profile-list-menu-7-action-1'));
    expect(screen.queryByTestId('action-panel')).toBeNull();
  });

  it('« Calendrier » ouvert sur un jour : un paramètre permis, comme les liens des notifications (décision 2026-12-03-actions-carte-app-link)', async () => {
    mockList = {
      ...list([item('7', { link: '/offers/7', actions: [{ label: 'Calendrier', style: 'default', confirm: null, submission: null, form: null, link: '/offers/7/calendar?day=2026-12-07' }, { label: 'Ailleurs', style: 'default', confirm: null, submission: null, form: null, link: 'https://example.com' }] })]),
      menu: true,
    };
    await renderScreen();

    await fireEvent.press(screen.getByTestId('profile-list-menu-7-toggle'));
    await fireEvent.press(screen.getByTestId('profile-list-menu-7-action-0'));
    expect(router.push).toHaveBeenLastCalledWith('/offers/7/calendar?day=2026-12-07');
    // Un lien hors de l'app : rien.
    jest.mocked(router.push).mockClear();
    await fireEvent.press(screen.getByTestId('profile-list-menu-7-toggle'));
    await fireEvent.press(screen.getByTestId('profile-list-menu-7-action-1'));
    expect(router.push).not.toHaveBeenCalled();
  });

  it('« Mes logements » : toutes les actions dans un menu « Actions » (décision 2026-11-21-actions-en-menu)', async () => {
    mockList = {
      ...list([item('7', { image: 'https://api.test/storage/7.jpg', link: '/offers/7', tag: { label: 'Publiée', tone: 'success', on_image: true }, actions: [{ label: 'Calendrier', style: 'default', confirm: null, submission: null, form: null, link: '/offers/7/calendar' }] })]),
      menu: true,
    };
    await renderScreen();

    // Fermé : ni Voir, ni Éditer, ni boutons, ni Retirer sur la carte.
    expect(screen.queryByTestId('profile-list-view-7')).toBeNull();
    expect(screen.queryByTestId('profile-list-edit-7')).toBeNull();
    expect(screen.queryByTestId('profile-list-delete-7')).toBeNull();
    expect(screen.queryByText('Calendrier')).toBeNull();
    // Trois petits points, sans texte ; « Actions » pour l'accessibilité (décision 2026-11-21-menu-trois-points).
    expect(screen.getByTestId('profile-list-menu-7-toggle')).not.toHaveTextContent('Actions');
    expect(screen.getByTestId('profile-list-menu-7-toggle').props.accessibilityLabel).toBe('Actions Carte 7');
    // Flottant, en haut à droite de la photo ; le statut passe en haut à gauche (décision 2026-11-21-menu-en-haut-a-droite).
    expect(StyleSheet.flatten(screen.getByTestId('profile-list-menu-7').props.style)).toMatchObject({ position: 'absolute', right: expect.any(Number), top: expect.any(Number) });
    expect(StyleSheet.flatten(screen.getByTestId('profile-list-item-7-status').props.style)).toMatchObject({ position: 'absolute', left: expect.any(Number) });

    // Ouvert : Voir, Éditer, Calendrier, Retirer, dans cet ordre.
    await fireEvent.press(screen.getByTestId('profile-list-menu-7-toggle'));
    expect(StyleSheet.flatten(screen.getByTestId('profile-list-menu-7-list').props.style)).toMatchObject({ position: 'absolute' });
    expect(within(screen.getByTestId('profile-list-menu-7-list')).getAllByRole('button').map((node) => node.props.testID)).toEqual([
      'profile-list-menu-7-edit',
      'profile-list-menu-7-action-0',
      'profile-list-menu-7-delete',
    ]);
    await fireEvent.press(screen.getByTestId('profile-list-menu-7-action-0'));
    expect(router.push).toHaveBeenLastCalledWith('/offers/7/calendar');
    // Choisir une entrée referme le menu.
    expect(screen.queryByTestId('profile-list-menu-7-list')).toBeNull();
    // Plus de « Voir » : toucher la carte ouvre la fiche, pas le formulaire (décision 2026-11-22-logements-carte-vers-fiche).
    await fireEvent.press(screen.getByTestId('profile-list-item-7'));
    expect(router.push).toHaveBeenLastCalledWith('/offers/7');
  });

  it('« Mes réservations » : le statut en haut à gauche de la photo, le cœur à droite (décision 2026-11-21-reservations-statut-coeur)', async () => {
    mockList = list([item('7', { image: 'https://api.test/storage/7.jpg', tag: { label: 'En attente', tone: 'warning', on_image: true }, favorite: { active: true, remove: { method: 'DELETE', endpoint: '/v1/offers/3/favorite', destructive: false, success: { action: 'stay', message: '' } }, list: 'offer.wishlist-picker', filter: { offer: '3' } } })]);
    await renderScreen();

    expect(screen.getByTestId('profile-list-item-7-favorite')).toBeTruthy();
    expect(StyleSheet.flatten(screen.getByTestId('profile-list-item-7-status').props.style)).toMatchObject({ position: 'absolute', left: expect.any(Number) });
    expect(screen.queryByTestId('profile-list-tag-7')).toBeNull();
  });

  it('« Notifications » du menu ouvre les notifications avec ses filtres déjà choisis (décision 2026-11-21-lien-notifications)', async () => {
    mockList = {
      ...list([item('7', { link: '/offers/7', actions: [{ label: 'Notifications', style: 'default', confirm: null, submission: null, form: null, link: '/notifications', list: 'notifications', filter: { type: 'booking', offer: '7' } }] })]),
      menu: true,
    };
    await renderScreen();

    await fireEvent.press(screen.getByTestId('profile-list-menu-7-toggle'));
    await fireEvent.press(screen.getByTestId('profile-list-menu-7-action-0'));
    expect(router.navigate).toHaveBeenLastCalledWith('/notifications');
    expect((await renderHook(() => filterStore.useListFilters('notifications'))).result.current.values).toEqual({ type: 'booking', offer: '7' });
  });

  it('le menu ouvert se referme au toucher ailleurs : le vide de la liste, la recherche (décision 2026-11-24-menu-se-ferme-au-toucher)', async () => {
    mockList = { ...list([item('7', { link: '/offers/7' })]), menu: true, search: 'Rechercher…' };
    await renderScreen();

    await fireEvent.press(screen.getByTestId('profile-list-menu-7-toggle'));
    expect(screen.getByTestId('profile-list-menu-7-list')).toBeTruthy();
    // Le vide autour des cartes prend le toucher seulement quand un menu est ouvert.
    expect(screen.getByTestId('profile-list-area').props.onStartShouldSetResponder()).toBe(true);
    await act(async () => {
      screen.getByTestId('profile-list-area').props.onResponderRelease();
    });
    expect(screen.queryByTestId('profile-list-menu-7-list')).toBeNull();
    expect(screen.getByTestId('profile-list-area').props.onStartShouldSetResponder()).toBe(false);

    await fireEvent.press(screen.getByTestId('profile-list-menu-7-toggle'));
    await fireEvent(screen.getByTestId('profile-list-search'), 'focus');
    expect(screen.queryByTestId('profile-list-menu-7-list')).toBeNull();
  });

  it('l’en-tête servi centré, son titre au style d’une page (18, gras), chaque ligne du sous-titre sur la sienne (décision web 2026-12-14-mes-packs)', async () => {
    mockList = { ...list([item('7')]), heading: { title: 'Pack 5 offres', subtitle: '1/5 offres\nJusqu’au 13 janv. 2027', title_style: 'title', align: 'center' } };
    await renderScreen();

    expect(StyleSheet.flatten(screen.getByTestId('profile-list-heading').props.style)).toMatchObject({ alignItems: 'center' });
    expect(StyleSheet.flatten(screen.getByTestId('profile-list-heading-title').props.style)).toMatchObject({ textAlign: 'center', fontSize: 18, fontWeight: '700' });
    expect(StyleSheet.flatten(screen.getByTestId('profile-list-heading-subtitle').props.style)).toMatchObject({ textAlign: 'center' });
    expect(screen.getByTestId('profile-list-heading-subtitle')).toHaveTextContent('1/5 offres Jusqu’au 13 janv. 2027');
  });

  it('la croix sur la photo demande d’abord la confirmation quand le serveur la demande (décision web 2026-12-14-mes-packs)', async () => {
    const alert = confirmAlert();
    mockRequest.mockResolvedValue(undefined);
    const remove = { label: 'Retirer du pack', confirm: 'Retirer cette offre du pack ?', on_image: true, confirm_on_image: true, method: 'DELETE', endpoint: '/v1/subscription-packs/2/offers/7', destructive: true, success: { action: 'back', message: 'Offre retirée du pack.' } };
    mockList = list([item('7', { image: 'https://api.test/storage/7.jpg', delete: remove })]);
    await renderScreen();

    await fireEvent.press(screen.getByTestId('profile-list-item-7-remove'));

    expect(alert).toHaveBeenCalledWith('Retirer cette offre du pack ?', undefined, expect.any(Array));
    await waitFor(() => expect(mockRequest).toHaveBeenCalledWith('/v1/subscription-packs/2/offers/7', expect.objectContaining({ method: 'DELETE' })));
  });

  it('un formulaire servi sur la croix s’ouvre dans un panneau, à la place de la confirmation (« Retirer du pack »)', async () => {
    const alert = confirmAlert();
    const definition = jest.spyOn(formDefinition, 'useFormDefinition').mockReturnValue({ data: undefined, isLoading: true } as never);
    const remove = { label: 'Retirer du pack', confirm: 'Retirer cette offre du pack ?', on_image: true, confirm_on_image: true, method: 'DELETE', endpoint: '/v1/subscription-packs/2/offers/7', destructive: true, success: { action: 'back', message: 'Offre retirée du pack.' }, form: { form: 'subscription.pack.remove_offer', record: '2.7' } };
    mockList = list([item('7', { image: 'https://api.test/storage/7.jpg', delete: remove })]);
    await renderScreen();

    await fireEvent.press(screen.getByTestId('profile-list-item-7-remove'));

    expect(alert).not.toHaveBeenCalled();
    expect(mockRequest).not.toHaveBeenCalledWith('/v1/subscription-packs/2/offers/7', expect.anything());
    expect(definition).toHaveBeenCalledWith('subscription.pack.remove_offer', '2.7');
    definition.mockRestore();
  });

  it('la croix sur la petite photo à gauche aussi, sans « Retirer » en texte (décision web 2026-12-15-selecteur-dans-le-panneau)', async () => {
    const alert = confirmAlert();
    mockRequest.mockResolvedValue(undefined);
    const remove = { label: 'Retirer du pack', confirm: 'Retirer cette offre du pack ?', on_image: true, confirm_on_image: true, method: 'DELETE', endpoint: '/v1/subscription-packs/2/offers/7', destructive: true, success: { action: 'back', message: 'Offre retirée du pack.' } };
    mockList = list([item('7', { image: 'https://api.test/storage/7.jpg', image_layout: 'side', delete: remove })]);
    await renderScreen();

    expect(screen.getByTestId('profile-list-item-7-side-photo')).toBeOnTheScreen();
    expect(screen.queryByText('Retirer du pack')).toBeNull();
    await fireEvent.press(screen.getByTestId('profile-list-item-7-remove'));

    expect(alert).toHaveBeenCalledWith('Retirer cette offre du pack ?', undefined, expect.any(Array));
    await waitFor(() => expect(mockRequest).toHaveBeenCalledWith('/v1/subscription-packs/2/offers/7', expect.objectContaining({ method: 'DELETE' })));
  });

  it('l’intitulé servi s’affiche sous les filtres, en tête des items, avec son sous-titre (décisions 2026-11-21-demandes-titre-sous-filtres et 2026-11-21-demandes-d-une-offre)', async () => {
    mockList = { ...list([item('7')]), heading: { title: 'Studio meublé à Akwa', subtitle: 'Location meublée · Studio · Douala' } };
    await renderScreen();

    expect(screen.getByTestId('profile-list-heading-title')).toHaveTextContent('Studio meublé à Akwa');
    expect(screen.getByTestId('profile-list-heading-subtitle')).toHaveTextContent('Location meublée · Studio · Douala');
    // À gauche, par défaut (demande du 2026-12-10, remplace la décision 2026-11-25-nombre-centre).
    expect(StyleSheet.flatten(screen.getByTestId('profile-list-heading').props.style)).toMatchObject({ alignItems: 'flex-start' });
    expect(StyleSheet.flatten(screen.getByTestId('profile-list-heading-title').props.style)).toMatchObject({ textAlign: 'left' });
    expect(StyleSheet.flatten(screen.getByTestId('profile-list-heading-subtitle').props.style)).toMatchObject({ textAlign: 'left' });
  });

  it('un intitulé sans titre : son sous-titre seul (décision 2026-11-21-demandes-titre-logement-barre)', async () => {
    mockList = { ...list([item('7')]), heading: { title: null, subtitle: 'Location · Appartement · Douala' } };
    await renderScreen();

    expect(screen.queryByTestId('profile-list-heading-title')).toBeNull();
    expect(screen.getByTestId('profile-list-heading-subtitle')).toHaveTextContent('Location · Appartement · Douala');
  });

  it('la note de l’intitulé, sous le titre, à part (décision 2026-12-04-note-en-tete-liste)', async () => {
    mockList = { ...list([item('7')]), heading: { title: 'Nettoyage Pro Douala', subtitle: null, note: 'En ligne jusqu’au 8 déc. 2026' } };
    await renderScreen();

    expect(screen.getByTestId('profile-list-heading-title')).toHaveTextContent('Nettoyage Pro Douala');
    expect(screen.queryByTestId('profile-list-heading-subtitle')).toBeNull();
    expect(screen.getByTestId('profile-list-heading-note')).toHaveTextContent('En ligne jusqu’au 8 déc. 2026');
  });

  it('sans intitulé, rien sous les filtres', async () => {
    mockList = list([item('7')]);
    await renderScreen();

    expect(screen.queryByTestId('profile-list-heading')).toBeNull();
  });

  it('sans photo, avec le menu : le texte s’arrête avant le bouton rond (décision 2026-11-21-demandes-sans-photo)', async () => {
    mockList = { ...list([item('7', { link: '/offers/7', tag: { label: 'En attente', tone: 'warning' }, actions: [{ label: 'Accepter', style: 'primary', confirm: null, submission: null, form: null, link: null }] })]), menu: true };
    await renderScreen();

    expect(screen.getByTestId('profile-list-menu-7-toggle')).toBeTruthy();
    expect(StyleSheet.flatten(screen.getByTestId('profile-list-item-7').props.style).paddingRight).toBeGreaterThan(32);
  });

  it('un titre avec son lien ouvre son écran ; le reste de la carte garde le sien (décision 2026-11-21-demandes-lien-membre)', async () => {
    mockList = list([item('7', { edit: null, title: 'Awa Ndiaye', title_link: '/members/3', link: '/notifications/0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d' })]);
    await renderScreen();

    // Le lien sur le texte seul, pas sur toute la ligne (décision 2026-11-22-liens-sur-le-texte).
    expect(StyleSheet.flatten(screen.getByTestId('profile-list-title-link-7').props.style)).toMatchObject({ alignSelf: 'flex-start' });
    await fireEvent.press(screen.getByTestId('profile-list-title-link-7'));
    expect(router.push).toHaveBeenLastCalledWith({ pathname: '/members/[id]', params: { id: '3' } });
    await fireEvent.press(screen.getByTestId('profile-list-item-7'));
    expect(router.push).toHaveBeenLastCalledWith('/notifications/0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d');
  });

  it('un sous-titre avec son lien ouvre son écran ; le reste de la carte garde le sien (décision 2026-11-22-reservations-lien-offre)', async () => {
    mockList = list([item('7', { edit: null, subtitle: 'Studio meublé à Akwa', subtitle_link: '/offers/12', link: '/notifications/0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d' })]);
    await renderScreen();

    const subtitle = screen.getByTestId('profile-list-subtitle-link-7');
    expect(subtitle).toHaveTextContent('Studio meublé à Akwa');
    await fireEvent.press(subtitle);
    expect(router.push).toHaveBeenLastCalledWith('/offers/12');
    await fireEvent.press(screen.getByTestId('profile-list-item-7'));
    expect(router.push).toHaveBeenLastCalledWith('/notifications/0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d');
  });

  it('sans photo : le statut et la pastille d’un compteur sur une ligne, au-dessus du titre (décision 2026-11-21-demandes-pastille-non-lues-total)', async () => {
    const unread = { label: '2 notifications non lues', list: 'notifications', filter: {}, link: '/notifications/0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d', tone: 'danger' };
    mockList = list([item('7', { tag: { label: 'En attente', tone: 'warning' }, counter: unread, counters: [unread] })]);
    await renderScreen();

    const row = screen.getByTestId('profile-list-tags-7');
    expect(within(row).getByTestId('profile-list-tag-7')).toHaveTextContent('En attente');
    expect(within(row).getByTestId('profile-list-badge-7')).toHaveTextContent('2 notifications non lues');
    expect(StyleSheet.flatten(screen.getByTestId('profile-list-badge-7').props.style).backgroundColor).toBe(TONE_COLORS.danger);
    expect(screen.queryByTestId('profile-list-counter-7')).toBeNull();
  });

  it('une carte mise en avant : sa bordure et un fond léger du ton servi ; les autres, comme avant (décision 2026-12-14-carte-mise-en-avant)', async () => {
    mockList = list([item('7', { emphasis: 'success' }), item('8')]);
    await renderScreen();

    const highlighted = StyleSheet.flatten(screen.getByTestId('profile-list-row-7').props.style);
    expect([highlighted.borderColor, highlighted.borderWidth, highlighted.backgroundColor]).toEqual(['#2E9D5B', 2, '#2E9D5B14']);
    const plain = StyleSheet.flatten(screen.getByTestId('profile-list-row-8').props.style);
    expect([plain.borderWidth, plain.backgroundColor]).toEqual([1, undefined]);
  });

  it('un texte servi avant le statut, sur sa ligne, pas en pastille (décision 2026-12-08-cartes-type-avant-statut)', async () => {
    mockList = list([item('7', { tag: { label: 'En attente', tone: 'warning' }, tag_text: 'Demande de séjour' })]);
    await renderScreen();

    const row = screen.getByTestId('profile-list-tags-7');
    expect(within(row).getByTestId('profile-list-tag-text-7')).toHaveTextContent('Demande de séjour');
    // Avant le statut.
    const children = row.props.children.filter(Boolean);
    expect(children[0].props.testID).toBe('profile-list-tag-text-7');
    expect(within(row).getByTestId('profile-list-tag-7')).toHaveTextContent('En attente');
  });

  it('une deuxième pastille servie, à côté du statut (décision 2026-12-05-deux-pastilles)', async () => {
    mockList = list([item('7', { tag: { label: 'Validé', tone: 'success' }, second_tag: { label: 'Affiché jusqu’au 4 mars 2027', tone: 'success' } })]);
    await renderScreen();

    const row = screen.getByTestId('profile-list-tags-7');
    expect(within(row).getByTestId('profile-list-tag-7')).toHaveTextContent('Validé');
    expect(within(row).getByTestId('profile-list-second-tag-7')).toHaveTextContent('Affiché jusqu’au 4 mars 2027');
  });

  it('le statut en bas emmène la deuxième pastille sur sa ligne, après le nom (décision web 2026-12-14-mes-partenaires-statut-sous-le-nom)', async () => {
    mockList = list([item('7', { image: 'https://example.test/logo.png', image_layout: 'side', tag: { label: 'Validé', tone: 'success', position: 'bottom' }, second_tag: { label: 'Pas affiché', tone: 'neutral' } })]);
    await renderScreen();

    expect(screen.queryByTestId('profile-list-tags-7')).toBeNull();
    expect(screen.getByTestId('profile-list-tag-7')).toHaveTextContent('Validé');
    expect(screen.getByTestId('profile-list-second-tag-7')).toHaveTextContent('Pas affiché');
  });

  it('le statut au-dessus du nom, à côté du logo, emmène la deuxième pastille sur sa ligne (décision web 2026-12-16-mes-partenaires-pastille-avant-le-nom)', async () => {
    mockList = list([item('7', { image: 'https://example.test/logo.png', image_layout: 'side', tag: { label: 'Validé', tone: 'success', position: 'above' }, second_tag: { label: 'Pas affiché', tone: 'neutral' } })]);
    await renderScreen();

    expect(screen.queryByTestId('profile-list-tags-7')).toBeNull();
    const row = screen.getByTestId('profile-list-tag-above-7');
    expect(within(row).getByTestId('profile-list-tag-7')).toHaveTextContent('Validé');
    expect(within(row).getByTestId('profile-list-second-tag-7')).toHaveTextContent('Pas affiché');
    // Dans la colonne du texte, avant le nom.
    const body = screen.getByTestId('profile-list-body-7');
    expect(within(body).getByTestId('profile-list-tag-above-7')).toBeTruthy();
  });

  it('un formulaire servi en panneau (un membre) s’ouvre à la hauteur de son contenu, les autres à taille maximale (décisions 2026-12-05-panneau-membre-hauteur et 2026-12-05-membre-formulaire-servi)', async () => {
    mockList = list([
      item('7', { tap: { label: 'Paul', style: 'default', confirm: null, submission: null, form: null, link: null, panel: { name: 'form', record: '/forms/partner.member?record=3.7' } } }),
      item('8', { rating: { average: 4, count: 1 }, rating_panel: { label: 'Avis', panel: { name: 'offer.reviews', record: '9' } } }),
    ]);
    await renderScreen();

    await fireEvent.press(screen.getByTestId('profile-list-item-7'));
    expect(screen.getByTestId('action-panel')).toHaveTextContent('form:/forms/partner.member?record=3.7');
    expect(StyleSheet.flatten(screen.getByTestId('profile-list-panel-content').props.style)).toMatchObject({ flexShrink: 1 });
    expect(StyleSheet.flatten(screen.getByTestId('profile-list-panel-content').props.style).flex).toBeUndefined();
    await fireEvent.press(screen.getByTestId('profile-list-panel-close'));
    await fireEvent.press(screen.getByTestId('profile-list-item-8-rating'));
    expect(StyleSheet.flatten(screen.getByTestId('profile-list-panel-content').props.style)).toMatchObject({ flex: 1 });
  });

  it('le panneau d’une carte montre son sous-titre servi (le titre de l’annonce d’un avis, décision web 2026-12-18-avis-cartes-sous-titre-du-panneau)', async () => {
    mockList = list([
      item('7', { tap: { label: 'Votre avis', style: 'default', confirm: null, submission: null, form: null, link: null, panel: { name: 'form', record: '/forms/offer.review.show?record=7.given' }, subtitle: 'Studio meublé à Akwa' } }),
      item('8', { tap: { label: 'Paul', style: 'default', confirm: null, submission: null, form: null, link: null, panel: { name: 'form', record: '/forms/partner.member?record=3.7' } } }),
    ]);
    await renderScreen();

    await fireEvent.press(screen.getByTestId('profile-list-item-7'));
    expect(screen.getByTestId('profile-list-panel-header')).toHaveTextContent('Votre avisStudio meublé à Akwa');
    await fireEvent.press(screen.getByTestId('profile-list-panel-close'));
    await fireEvent.press(screen.getByTestId('profile-list-item-8'));
    expect(screen.queryByTestId('profile-list-panel-subtitle')).toBeNull();
  });

  it('une personne : sa photo ronde, sinon ses initiales dans un cercle (décision 2026-12-05-membres-initiales)', async () => {
    mockList = list([
      item('7', { image: null, image_layout: 'avatar', initials: 'PE' }),
      item('8', { image: 'http://api.test/awa.jpg', image_layout: 'avatar', initials: 'AN' }),
    ]);
    await renderScreen();

    expect(within(screen.getByTestId('profile-list-item-7-avatar')).getByTestId('avatar-initials')).toHaveTextContent(/^PE$/);
    expect(within(screen.getByTestId('profile-list-item-8-avatar')).getByTestId('avatar-image')).toBeTruthy();
    expect(screen.queryByTestId('profile-list-item-7-side-empty')).toBeNull();
  });

  it('une carte de « Messages » : la personne en petit devant son nom, la date sous son nom, sans photo de carte (décision 2026-12-09-cartes-messages-avatar)', async () => {
    mockList = list([item('9', { image: 'http://api.test/jm.jpg', image_layout: 'avatar_inline', initials: 'JM', date_text: 'hier à 18:45', quote: 'Bonjour' })]);
    await renderScreen();

    const header = screen.getByTestId('profile-list-item-9-inline-header');
    expect(within(header).getByTestId('avatar-image')).toBeTruthy();
    expect(within(header).getByTestId('profile-list-title-9')).toBeTruthy();
    expect(within(header).getByTestId('profile-list-date-9')).toHaveTextContent('hier à 18:45');
    expect(screen.getAllByTestId('profile-list-date-9')).toHaveLength(1);
    expect(screen.getByTestId('profile-list-quote-9')).toHaveTextContent('Bonjour');
  });

  it('une carte à la photo à côté du nom : son bouton sur sa propre ligne, dessous (décision web 2026-12-12-boutons-sous-les-cartes-avatar)', async () => {
    const button = (label: string) => ({ label, style: 'primary', confirm: null, submission: null, form: null, link: null });
    mockList = list([
      item('9', { edit: null, delete: null, image_layout: 'avatar_inline', initials: '', date_text: 'hier à 18:45', actions: [button('Laisser votre avis')] }),
      item('10', { edit: null, delete: null, image_layout: 'avatar_inline', initials: '', date_text: 'hier à 18:45' }),
    ]);
    await renderScreen();

    expect(StyleSheet.flatten(screen.getByTestId('profile-list-row-9').props.style).flexDirection).toBe('column');
    expect(screen.getByText('Laisser votre avis')).toBeTruthy();
    // Sans bouton : rien ne change.
    expect(StyleSheet.flatten(screen.getByTestId('profile-list-row-10').props.style).flexDirection).toBe('row');
  });

  it('une carte de « Messages » sans photo ni initiales : une icône d\'utilisateur (décision web 2026-12-09-icone-utilisateur)', async () => {
    mockList = list([item('9', { image_layout: 'avatar_inline', initials: '', date_text: 'hier à 18:45' }), item('10', { image_layout: 'avatar_inline', initials: 'AN' })]);
    await renderScreen();

    expect(within(screen.getByTestId('profile-list-item-9-avatar')).getByTestId('avatar-icon')).toBeTruthy();
    expect(within(screen.getByTestId('profile-list-item-9-avatar')).queryByTestId('avatar-initials')).toBeNull();
    expect(within(screen.getByTestId('profile-list-item-10-avatar')).getByTestId('avatar-initials')).toHaveTextContent('AN');
  });

  it('une carte de « Messages » : la pastille des non lus flotte en haut à droite de la carte (décision web 2026-12-09-non-lus-en-haut-a-droite)', async () => {
    mockList = list([item('9', { image_layout: 'avatar_inline', initials: 'DV', date_text: 'hier à 18:45', quote: 'Bonjour', unread_count: 3 }), item('10', { image_layout: 'avatar_inline', initials: 'DM', unread_count: 1 })]);
    await renderScreen();

    const pill = screen.getByTestId('profile-list-unread-9');
    expect(pill).toHaveTextContent('3');
    expect(StyleSheet.flatten(pill.parent?.props.style)).toMatchObject({ position: 'absolute' });
    // Hors de la ligne du message, qui ne garde que le message.
    expect(within(screen.getByTestId('profile-list-quote-9').parent?.parent as never).queryByTestId('profile-list-unread-9')).toBeNull();
    // Sans message, la pastille flotte quand même.
    expect(screen.getByTestId('profile-list-unread-10')).toHaveTextContent('1');
  });

  it('un menu ouvert se ferme en touchant ailleurs, sans rien ouvrir, ou en faisant défiler (décision 2026-11-21-menu-fermer-ailleurs)', async () => {
    mockList = {
      ...list([
        item('7', { edit: null, link: '/offers/7', actions: [{ label: 'Calendrier', style: 'default', confirm: null, submission: null, form: null, link: '/offers/7/calendar' }] }),
        item('8', { edit: null, link: '/offers/8', actions: [{ label: 'Calendrier', style: 'default', confirm: null, submission: null, form: null, link: '/offers/8/calendar' }] }),
      ]),
      menu: true,
    };
    await renderScreen();

    // Retoucher ⋮ le ferme.
    await fireEvent.press(screen.getByTestId('profile-list-menu-7-toggle'));
    expect(screen.getByTestId('profile-list-menu-7-list')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('profile-list-menu-7-toggle'));
    expect(screen.queryByTestId('profile-list-menu-7-list')).toBeNull();
    // Toucher une carte le ferme, sans l'ouvrir.
    await fireEvent.press(screen.getByTestId('profile-list-menu-7-toggle'));
    await fireEvent.press(screen.getByTestId('profile-list-item-8'));
    expect(screen.queryByTestId('profile-list-menu-7-list')).toBeNull();
    expect(router.push).not.toHaveBeenCalled();
    // Menu fermé : la carte s'ouvre.
    await fireEvent.press(screen.getByTestId('profile-list-item-8'));
    expect(router.push).toHaveBeenLastCalledWith('/offers/8');
    // Faire défiler le ferme.
    await fireEvent.press(screen.getByTestId('profile-list-menu-8-toggle'));
    await fireEvent(screen.getByTestId('profile-list'), 'scrollBeginDrag');
    expect(screen.queryByTestId('profile-list-menu-8-list')).toBeNull();
  });

  it('la note sous le prix, sur sa ligne, à droite (décision 2026-11-21-accueil-note-sous-le-prix)', async () => {
    mockList = list([item('7', { highlight: '45 000 FCFA / jour', rating: { average: 4, count: 1 } })]);
    await renderScreen();

    expect(screen.getByTestId('profile-list-item-7-highlight')).toHaveTextContent('45 000 FCFA / jour');
    expect(StyleSheet.flatten(screen.getByTestId('profile-list-item-7-stars-row').props.style).justifyContent).toBe('flex-end');
  });

  it('les espacements de la carte de l’accueil : 8 de marge, 4 entre les lignes (décision 2026-11-22-cartes-espacements-accueil)', async () => {
    mockList = list([item('7', { image: 'https://api.test/storage/7.jpg', link: '/offers/7' })]);
    await renderScreen();

    expect(StyleSheet.flatten(screen.getByTestId('profile-list-row-7').props.style)).toMatchObject({ padding: 8, gap: 4 });
    expect(StyleSheet.flatten(screen.getByTestId('profile-list-item-7').props.style)).toMatchObject({ gap: 4 });
    expect(StyleSheet.flatten(screen.getByTestId('profile-list-body-7').props.style)).toMatchObject({ paddingHorizontal: 8, paddingVertical: 4 });
    // Le titre en gras, à la taille de l'accueil (décision 2026-11-22-cartes-titre-gras).
    expect(StyleSheet.flatten(screen.getByTestId('profile-list-title-7').props.style).fontWeight).toBe(700);
  });

  it('le type de demande et les dates sur leur ligne, sous le sous-titre (décision 2026-11-22-reservations-ligne-dates)', async () => {
    mockList = list([item('7', { subtitle: 'Studio meublé à Akwa', detail: 'Séjour · du 2 déc. 2026 au 6 déc. 2026' })]);
    await renderScreen();

    expect(screen.getByText('Studio meublé à Akwa')).toBeTruthy();
    expect(screen.getByTestId('profile-list-detail-7')).toHaveTextContent('Séjour · du 2 déc. 2026 au 6 déc. 2026');
    // En gris, comme le sous-titre.
    expect(StyleSheet.flatten(screen.getByTestId('profile-list-detail-7').props.style).color).toBe(StyleSheet.flatten(screen.getByText('Studio meublé à Akwa').props.style).color);
  });

  it('les vues : un œil suivi du nombre, sous le sous-titre, sur une carte à photo ou à image de côté (décision 2026-11-25-vues-oeil)', async () => {
    mockList = list([item('7', { subtitle: 'Studio meublé à Akwa', views: { count: 12, label: '12 vues' } }), item('8', { image_layout: 'side', views: { count: 0, label: 'Aucune vue' } })]);
    await renderScreen();

    expect(screen.getByTestId('profile-list-views-7-count')).toHaveTextContent('12');
    expect(screen.getByLabelText('12 vues')).toBeTruthy();
    expect(screen.getByTestId('profile-list-views-8-count')).toHaveTextContent('0');
    // Plus petit sur une carte à image de côté (« Mes partenaires », décision 2026-11-25-vues-cartes-partenaires).
    expect(StyleSheet.flatten(screen.getByTestId('profile-list-views-8-count').props.style).fontSize).toBe(12);
    expect(StyleSheet.flatten(screen.getByTestId('profile-list-views-7-count').props.style).fontSize).toBe(14);
  });

  it('la date de la dernière notification après le message, à droite, avec le mois en lettres (décisions 2026-11-22-demandes-date-apres-message et 2026-11-22-dates-sans-chiffres)', async () => {
    mockList = list([
      item('7', { title: 'Awa Ndiaye', quote: 'Arrivée vers 18 h.', date: new Date(Date.now() - 5 * 60 * 1000).toISOString(), date_text: 'il y a 5 min' }),
      item('8', { title: 'Paul Mbia', date: '2026-01-03T10:00:00Z', date_text: '3 janv. 2026 11:00' }),
    ]);
    await renderScreen();

    // Après le message, alignée à droite.
    const date = screen.getByTestId('profile-list-date-7');
    expect(StyleSheet.flatten(date.props.style)).toMatchObject({ textAlign: 'right' });
    const order = screen.getAllByText(/^(Awa Ndiaye|Arrivée vers 18 h\.|il y a 5 min)$/).map((node) => String(node.props.children));
    expect(order).toEqual(['Awa Ndiaye', 'Arrivée vers 18 h.', 'il y a 5 min']);
    // Le texte servi par le serveur (décision 2026-11-25-dates-formatees-serveur) : avant hier, la date, mois en lettres, et l'heure.
    expect(screen.getByTestId('profile-list-date-8')).toHaveTextContent(/^3 janv\. 2026 \d{2}:\d{2}$/);
  });

  it('le message après le texte (décision 2026-11-22-demandes-message-apres-texte)', async () => {
    mockList = list([item('7', { title: 'Awa Ndiaye', subtitle: 'Séjour · du 2 au 6 déc.', quote: 'Arrivée vers 18 h.' })]);
    await renderScreen();

    // Les textes dans l'ordre de l'écran.
    const order = screen.getAllByText(/^(Awa Ndiaye|Arrivée vers 18 h\.|Séjour · du 2 au 6 déc\.)$/).map((node) => String(node.props.children));
    expect(order).toEqual(['Awa Ndiaye', 'Séjour · du 2 au 6 déc.', 'Arrivée vers 18 h.']);
  });

  it('sur une carte à photo, le rond vert flotte en bas à droite de la photo, hors des coins du statut et du cœur (décision web 2026-12-12-non-lus-flottant-partout)', async () => {
    mockList = list([item('7', { image: 'https://api.test/storage/7.jpg', tag: { label: 'Terminée', tone: 'neutral', on_image: true }, unread_count: 2 })]);
    await renderScreen();

    const pill = screen.getByTestId('profile-list-unread-7');
    expect(pill).toHaveTextContent('2');
    expect(StyleSheet.flatten(pill.parent?.props.style)).toMatchObject({ position: 'absolute', bottom: expect.any(Number), right: expect.any(Number) });
    expect(screen.getByTestId('profile-list-item-7-status')).toBeTruthy();
  });

  it('à côté d\u2019une image, la ligne des pastilles ne garde la place du menu ⋮ que s\u2019il a des entrées (décision web 2026-12-17-pastilles-sans-place-du-menu)', async () => {
    const tags = { tag: { label: 'Expire dans 3 jours', tone: 'success' }, second_tag: { label: 'Paiement en attente', tone: 'warning' } };
    mockList = {
      ...list([
        item('7', { image: 'https://api.test/storage/7.jpg', image_layout: 'side', edit: null, delete: null, ...tags }),
        item('8', { image: 'https://api.test/storage/8.jpg', image_layout: 'side', ...tags }),
      ]),
      menu: true,
    };
    await renderScreen();

    expect(StyleSheet.flatten(screen.getByTestId('profile-list-tags-7').props.style).paddingRight).toBeUndefined();
    expect(StyleSheet.flatten(screen.getByTestId('profile-list-tags-8').props.style).paddingRight).toBeGreaterThan(0);
  });

  it('un menu sans entrée ne prend pas le haut à droite de la photo : le rond vert y va (décision web 2026-12-12-mes-offres-non-lus-en-rond)', async () => {
    mockList = { ...list([item('7', { image: 'https://api.test/storage/7.jpg', edit: null, delete: null, tag: { label: 'Publiée', tone: 'success', on_image: true }, unread_count: 3 })]), menu: true };
    await renderScreen();

    expect(StyleSheet.flatten(screen.getByTestId('profile-list-item-7-status').props.style)).toMatchObject({ left: expect.any(Number) });
    expect(StyleSheet.flatten(screen.getByTestId('profile-list-unread-7').parent?.props.style)).toMatchObject({ position: 'absolute', top: expect.any(Number), right: expect.any(Number) });
  });

  it('le statut servi à gauche de la photo : le rond vert prend le haut à droite (décision web 2026-12-12-statut-a-gauche-non-lus-a-droite)', async () => {
    mockList = list([item('7', { image: 'https://api.test/storage/7.jpg', tag: { label: 'Terminée', tone: 'neutral', on_image: true, position: 'left' }, unread_count: 1 })]);
    await renderScreen();

    expect(StyleSheet.flatten(screen.getByTestId('profile-list-item-7-status').props.style)).toMatchObject({ position: 'absolute', left: expect.any(Number) });
    expect(StyleSheet.flatten(screen.getByTestId('profile-list-unread-7').parent?.props.style)).toMatchObject({ position: 'absolute', top: expect.any(Number), right: expect.any(Number) });
  });

  it('le nombre de non lus en rond vert, flottant en haut à droite de toute carte (décision web 2026-12-12-non-lus-flottant-partout)', async () => {
    mockList = list([item('7', { title: 'Awa Ndiaye', quote: 'Arrivée vers 18 h.', unread_count: 2 }), item('8', { title: 'Paul Mbia', quote: 'Bonjour' })]);
    await renderScreen();

    const pill = screen.getByTestId('profile-list-unread-7');
    expect(pill).toHaveTextContent('2');
    expect(pill.props.accessibilityLabel).toBe('Notifications non lues : 2');
    // Vert franc, chiffre en blanc (décision 2026-11-22-demandes-pastille-vert-franc).
    expect(StyleSheet.flatten(within(pill).getByText('2').props.style).color).toBe('#ffffff');
    // Flottant, hors de la ligne du message, même sur une carte sans photo à côté du nom.
    expect(StyleSheet.flatten(pill.parent?.props.style)).toMatchObject({ position: 'absolute' });
    expect(within(screen.getByTestId('profile-list-quote-7').parent?.parent as never).queryByTestId('profile-list-unread-7')).toBeNull();
    expect(screen.queryByTestId('profile-list-unread-8')).toBeNull();
  });

  it('« Demandes » du menu ouvre la liste des demandes reçues, le logement choisi (décision 2026-11-21-demandes-comme-mes-reservations)', async () => {
    mockList = {
      ...list([item('7', { link: '/offers/7', actions: [{ label: 'Demandes', style: 'default', confirm: null, submission: null, form: null, link: null, list: 'offer.bookings.received', filter: { offer: '7' } }] })]),
      menu: true,
    };
    await renderScreen();

    await fireEvent.press(screen.getByTestId('profile-list-menu-7-toggle'));
    await fireEvent.press(screen.getByTestId('profile-list-menu-7-action-0'));
    expect(router.push).toHaveBeenLastCalledWith({ pathname: '/lists/[list]', params: { list: 'offer.bookings.received' } });
    expect((await renderHook(() => filterStore.useListFilters('offer.bookings.received'))).result.current.values).toEqual({ offer: '7' });
  });

  it('une réservation ouvre la page de sa notification (décision 2026-11-21-reservation-comme-notification)', async () => {
    mockList = list([item('7', { edit: null, link: '/notifications/0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d' }), item('8', { edit: null, link: '/notifications/../../etc' })]);
    await renderScreen();

    await fireEvent.press(screen.getByTestId('profile-list-item-7'));
    expect(router.push).toHaveBeenLastCalledWith('/notifications/0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d');
    // Un lien qui n'est pas un identifiant n'ouvre rien.
    jest.mocked(router.push).mockClear();
    await fireEvent.press(screen.getByTestId('profile-list-item-8'));
    expect(router.push).not.toHaveBeenCalled();
  });

  it('le statut sur la photo, à la place du cœur, quand l’API le demande (décision 2026-11-21-statut-a-la-place-du-coeur)', async () => {
    mockList = list([
      item('7', { image: 'https://api.test/storage/7.jpg', tag: { label: 'Publiée', tone: 'success', on_image: true } }),
      item('8', { tag: { label: 'Brouillon', tone: 'neutral', on_image: true } }),
      item('9', { image: 'https://api.test/storage/9.jpg', tag: { label: 'En attente', tone: 'warning' } }),
    ]);
    await renderScreen();

    // Avec photo : sur la photo, en haut à droite.
    expect(screen.getByTestId('profile-list-item-7-status')).toHaveTextContent('Publiée');
    expect(StyleSheet.flatten(screen.getByTestId('profile-list-item-7-status').props.style)).toMatchObject({ position: 'absolute' });
    expect(screen.queryByTestId('profile-list-tag-7')).toBeNull();
    // Sans photo, ou sans la demande de l'API : sous la photo, comme avant.
    expect(screen.getByTestId('profile-list-tag-8')).toHaveTextContent('Brouillon');
    expect(screen.getByTestId('profile-list-tag-9')).toHaveTextContent('En attente');
    expect(screen.queryByTestId('profile-list-item-9-status')).toBeNull();
  });

  it('sans photo : la corbeille à droite du texte, sans « Éditer » ; toucher la carte ouvre le formulaire (décisions 2026-11-21-corbeille-a-droite et 2026-11-21-sans-editer-adresses)', async () => {
    mockList = list([item('8')]);
    await renderScreen();

    // La corbeille sur la ligne du texte, sans le mot « Retirer » ; ni « Éditer », ni ligne d'actions.
    expect(within(screen.getByTestId('profile-list-row-8')).queryByText('Retirer')).toBeNull();
    expect(screen.getByTestId('profile-list-delete-8').props.accessibilityLabel).toBe('Retirer Carte 8');
    expect(screen.queryByTestId('profile-list-edit-8')).toBeNull();
    expect(screen.queryByTestId('profile-list-actions-8')).toBeNull();
    expect(StyleSheet.flatten(screen.getByTestId('profile-list-row-8').props.style).flexDirection).toBe('row');
    await fireEvent.press(screen.getByTestId('profile-list-item-8'));
    expect(router.push).toHaveBeenLastCalledWith({ pathname: '/forms/[form]', params: { form: 'payments.card', record: '8' } });
  });

  it('un écran et un formulaire : « Voir », « Éditer » et « Retirer » sur la ligne des actions', async () => {
    // Décision 2026-11-19-nuit-voir-editer-retirer.
    mockList = list([item('7', { image: 'https://api.test/storage/7.jpg', link: '/offers/7' })]);
    await renderScreen();

    await fireEvent.press(screen.getByTestId('profile-list-view-7'));
    expect(router.push).toHaveBeenLastCalledWith('/offers/7');
    await fireEvent.press(screen.getByTestId('profile-list-edit-7'));
    expect(router.push).toHaveBeenLastCalledWith({ pathname: '/forms/[form]', params: { form: 'payments.card', record: '7' } });
    expect(screen.getByTestId('profile-list-delete-7')).toBeTruthy();
    // Toucher la carte ouvre toujours le formulaire.
    await fireEvent.press(screen.getByTestId('profile-list-item-7'));
    expect(router.push).toHaveBeenLastCalledWith({ pathname: '/forms/[form]', params: { form: 'payments.card', record: '7' } });
  });

  it('vide : affiche le texte servi par l’API', async () => {
    mockList = list([]);
    await renderScreen();

    expect(screen.getByTestId('profile-list-empty').props.children).toBe('Aucune carte.');
  });

  it('le lien de création est fixe, hors de la partie qui défile, avant la liste', async () => {
    await renderScreen();

    // Zone fixe puis liste : le lien n'est pas dans la FlatList (`profile-list`).
    const order = screen.getAllByTestId(/^profile-list(-create)?$/).map((node) => node.props.testID);
    expect(order).toEqual(['profile-list-create', 'profile-list']);
    expect(screen.getByTestId('profile-list-bar')).toBeTruthy();
  });

  it('le bouton de création ouvre le formulaire vide', async () => {
    await renderScreen();

    await fireEvent.press(screen.getByTestId('profile-list-create'));

    expect(router.push).toHaveBeenCalledWith({ pathname: '/forms/[form]', params: { form: 'payments.card' } });
  });

  it('sans bouton de création, un lien servi sous la recherche ouvre son écran (décision 2026-12-05-lien-sous-la-recherche)', async () => {
    mockList = list([], { create: null, top_link: { label: 'Invitations en attente', link: '/pages/invitations.received', icon: { ios: 'envelope', android: 'mail' }, count: 2 } });
    await renderScreen();

    // Comme « Filtres » : l'icône, le libellé, le nombre en pastille (décision 2026-12-05-lien-invitations-icone-badge).
    expect(screen.getByTestId('profile-list-create')).toHaveTextContent('Invitations en attente', { exact: false });
    expect(screen.getByTestId('profile-list-create-badge')).toHaveTextContent('2');
    await fireEvent.press(screen.getByTestId('profile-list-create'));
    expect(router.push).toHaveBeenCalledWith({ pathname: '/pages/[page]', params: { page: 'invitations.received' } });
  });

  it('un lien sous la recherche vers une liste servie l’ouvre avec ses filtres choisis (décision web 2026-12-13-membres-invitations-en-attente)', async () => {
    mockList = list([], { create: null, top_link: { label: 'Invitations en attente', link: '/lists/partner.invitations', count: 1, list: 'partner.invitations', filter: { partner: '17' } } });
    await renderScreen();

    const setValues = jest.spyOn(filterStore, 'setFilterValues');
    await fireEvent.press(screen.getByTestId('profile-list-create'));
    expect(setValues).toHaveBeenCalledWith('partner.invitations', { partner: '17' });
    setValues.mockRestore();
    expect(router.push).toHaveBeenCalledWith({ pathname: '/lists/[list]', params: { list: 'partner.invitations' } });
  });

  it('un lien sous la recherche servi `opens_in: sheet` ouvre sa liste dans un panneau, sans changer d’écran (décision web 2026-12-17-invitations-en-panneau)', async () => {
    mockList = list([], { create: null, top_link: { label: 'Invitations en attente', link: '/lists/partner.invitations', count: 1, list: 'partner.invitations', filter: { partner: '17' }, opens_in: 'sheet' } });
    await renderScreen();

    await fireEvent.press(screen.getByTestId('profile-list-create'));
    expect(screen.getByTestId('profile-list-header-list')).toHaveTextContent('partner.invitations:{"partner":"17"}');
    expect(router.push).not.toHaveBeenCalled();
  });

  it('le lien de création lié à un enregistrement, avec son icône : son formulaire en panneau, sans changer d’écran (décision web 2026-12-14-inviter-sous-la-recherche)', async () => {
    // Le formulaire du panneau, chargé.
    const definition = jest.spyOn(formDefinition, 'useFormDefinition').mockReturnValue({ data: undefined, isLoading: true } as never);
    mockList = list([], { create: { label: 'Inviter un membre', form: 'partner.invite', record: '17', opens_in: 'sheet', icon: { ios: 'person.badge.plus', android: 'person_add' } } });
    await renderScreen();

    expect(screen.getByTestId('profile-list-create')).toHaveTextContent('Inviter un membre', { exact: false });
    await fireEvent.press(screen.getByTestId('profile-list-create'));
    expect(router.push).not.toHaveBeenCalled();
    expect(definition).toHaveBeenCalledWith('partner.invite', '17');
    definition.mockRestore();
  });

  it('toucher une carte dont le formulaire s’ouvre en panneau : le panneau, sans changer d’écran (décision web 2026-12-14-invitations-recues-liste)', async () => {
    const definition = jest.spyOn(formDefinition, 'useFormDefinition').mockReturnValue({ data: undefined, isLoading: true } as never);
    mockList = list([item('7', { delete: null, edit: null, tap: { label: 'Devenir membre', style: 'default', confirm: null, submission: null, form: { form: 'partner.invitation.accept', record: '7' }, opens_in: 'sheet' } })]);
    await renderScreen();

    await fireEvent.press(screen.getByTestId('profile-list-item-7'));
    expect(router.push).not.toHaveBeenCalled();
    expect(definition).toHaveBeenCalledWith('partner.invitation.accept', '7');
    definition.mockRestore();
  });

  it('un lien servi vers un écran inconnu n’est pas montré', async () => {
    mockList = list([], { create: null, top_link: { label: 'Ailleurs', link: 'https://example.test' } });
    await renderScreen();

    expect(screen.queryByTestId('profile-list-create')).toBeNull();
  });

  it('toucher un item ouvre son formulaire lié à l’enregistrement', async () => {
    await renderScreen();

    await fireEvent.press(screen.getByTestId('profile-list-item-7'));

    expect(router.push).toHaveBeenCalledWith({ pathname: '/forms/[form]', params: { form: 'payments.card', record: '7' } });
  });

  it('sans formulaire, toucher un item ouvre l’écran qu’il désigne (une offre en favori)', async () => {
    mockList = list([
      item('7', { edit: null, delete: null, link: '/offers/7' }),
      item('8', { edit: null, delete: null, link: 'https://evil.test' }),
      item('9', { edit: null, delete: null, link: '/forms/delete-account' }),
    ]);
    await renderScreen();

    await fireEvent.press(screen.getByTestId('profile-list-item-7'));
    expect(router.push).toHaveBeenCalledWith('/offers/7');

    // Un lien qui n'est pas un écran de l'app est ignoré.
    await fireEvent.press(screen.getByTestId('profile-list-item-8'));
    await fireEvent.press(screen.getByTestId('profile-list-item-9'));
    expect(router.push).toHaveBeenCalledTimes(1);
  });

  it('retirer un item : confirmation, envoi décrit, message, puis liste rechargée depuis le début', async () => {
    const alert = confirmAlert();
    mockRequest.mockResolvedValue(undefined);
    await renderScreen();
    mockReload.mockClear();

    await fireEvent.press(screen.getByTestId('profile-list-delete-7'));

    expect(alert).toHaveBeenCalledWith('Retirer cette carte ?', undefined, expect.any(Array));
    await waitFor(() => expect(mockReload).toHaveBeenCalled());
    expect(mockRequest).toHaveBeenCalledWith('/v1/payments/cards/7', { method: 'DELETE', body: {} });
    // Le message dans le bandeau flottant (décision 2026-11-21-bandeau-messages).
    expect(currentToast()).toMatchObject({ message: 'Carte retirée.', tone: 'success' });
  });

  it('une action servie avec une icône : l’icône seule, sans bordure, qui confirme puis envoie (décision web 2026-12-13-annuler-invitation-sur-la-carte)', async () => {
    const alert = confirmAlert();
    mockRequest.mockResolvedValue(undefined);
    mockList = list([
      item('7', {
        delete: null,
        actions: [
          {
            label: 'Annuler l’invitation',
            style: 'destructive',
            confirm: 'Annuler cette invitation ?',
            submission: { method: 'DELETE', endpoint: '/v1/partners/3/invitations/7', destructive: true, success: { action: 'back', message: 'Invitation annulée.' } },
            form: null,
            icon: { ios: 'xmark.circle', android: 'cancel' },
          },
        ],
      }),
    ]);
    await renderScreen();

    // L'icône seule : pas de texte affiché, le libellé pour l'accessibilité.
    const link = screen.getByTestId('profile-list-action-7-destructive');
    expect(link).not.toHaveTextContent('Annuler l’invitation');
    expect(link.props.accessibilityLabel).toBe('Annuler l’invitation');
    expect(StyleSheet.flatten(link.props.style).borderWidth).toBeUndefined();
    await fireEvent.press(link);

    expect(alert).toHaveBeenCalledWith('Annuler cette invitation ?', undefined, expect.any(Array));
    await waitFor(() => expect(mockRequest).toHaveBeenCalledWith('/v1/partners/3/invitations/7', { method: 'DELETE', body: {} }));
  });

  it('annuler la confirmation : rien n’est envoyé', async () => {
    jest.spyOn(Alert, 'alert').mockImplementation((_title, _message, buttons?: AlertButton[]) => {
      buttons?.find((button) => button.style === 'cancel')?.onPress?.();
    });
    await renderScreen();

    await fireEvent.press(screen.getByTestId('profile-list-delete-7'));

    expect(mockRequest).not.toHaveBeenCalled();
  });

  it('retrait refusé par l’API : une erreur, et la liste est rechargée', async () => {
    confirmAlert();
    mockRequest.mockRejectedValue(new Error('404'));
    await renderScreen();

    await fireEvent.press(screen.getByTestId('profile-list-delete-7'));

    await waitFor(() => expect(currentToast()?.tone).toBe('danger'));
  });

  it.each([
    ['vers une autre adresse', { endpoint: 'https://example.test/v1/payments/cards/7' }],
    ['méthode inconnue', { method: 'GET' }],
    ['suite inconnue', { success: { action: 'open-url', message: 'x' } }],
  ])('retrait %s : pas de bouton, rien n’est envoyé', async (_name, change) => {
    mockList = list([item('7', { delete: { ...item('7').delete!, ...change } })]);
    await renderScreen();

    expect(screen.queryByTestId('profile-list-delete-7')).toBeNull();
    expect(screen.getByText('Carte 7')).toBeTruthy();
  });

  it('lecture seule : ni création, ni édition, ni retrait', async () => {
    mockList = list([item('7', { edit: null, delete: null })], { create: null });
    await renderScreen();

    await fireEvent.press(screen.getByTestId('profile-list-item-7'));

    expect(router.push).not.toHaveBeenCalled();
    expect(screen.queryByTestId('profile-list-create')).toBeNull();
    expect(screen.queryByTestId('profile-list-delete-7')).toBeNull();
  });

  it('premier affichage : pas de rechargement en plus du chargement initial', async () => {
    await renderScreen();

    expect(mockReload).not.toHaveBeenCalled();
  });

  it('en approchant du bas, charge la page suivante tant qu’il en reste', async () => {
    mockPaging = { hasNextPage: true, isFetchingNextPage: false };
    await renderScreen();

    await act(async () => {
      fireEvent(screen.getByTestId('profile-list'), 'onEndReached', { distanceFromEnd: 10 });
    });

    expect(mockFetchNextPage).toHaveBeenCalledTimes(1);
  });

  it('dernière page atteinte : ne demande plus rien', async () => {
    await renderScreen();

    await act(async () => {
      fireEvent(screen.getByTestId('profile-list'), 'onEndReached', { distanceFromEnd: 10 });
    });

    expect(mockFetchNextPage).not.toHaveBeenCalled();
  });

  it('suite en cours de chargement : indicateur en pied de liste', async () => {
    mockPaging = { hasNextPage: true, isFetchingNextPage: true };
    await renderScreen();

    expect(screen.getByTestId('profile-list-loading-more')).toBeTruthy();
  });

  it('tirer vers le bas recharge depuis le début', async () => {
    await renderScreen();
    mockReload.mockClear();

    await act(async () => {
      fireEvent(screen.getByTestId('profile-list'), 'onRefresh');
    });

    expect(mockReload).toHaveBeenCalledTimes(1);
  });

  it('au retour d’un formulaire enregistré, son message est dans le bandeau, pas dans la liste', async () => {
    backWithNotice('Carte enregistrée.');
    await renderScreen();

    expect(router.back).toHaveBeenCalled();
    expect(currentToast()).toMatchObject({ message: 'Carte enregistrée.', tone: 'success' });
    expect(screen.queryByText('Carte enregistrée.')).toBeNull();
  });

  it('liste non cherchable : pas de champ de recherche', async () => {
    await renderScreen();

    expect(screen.queryByTestId('profile-list-search')).toBeNull();
  });

  it('liste cherchable : la recherche part une fois, après la pause de frappe', async () => {
    jest.useFakeTimers();
    mockList = list([item('7')], { search: 'Rechercher une carte…' });
    await renderScreen();

    expect(screen.getByTestId('profile-list-search').props.placeholder).toBe('Rechercher une carte…');
    await fireEvent.changeText(screen.getByTestId('profile-list-search'), 'vi');
    await act(async () => jest.advanceTimersByTime(100));
    await fireEvent.changeText(screen.getByTestId('profile-list-search'), 'visa ');
    await act(async () => jest.advanceTimersByTime(299));
    expect(searches()).toEqual(['']);

    await act(async () => jest.advanceTimersByTime(1));
    expect(searches()).toEqual(['', 'visa']);
  });

  it('recherche sans résultat : « Aucun résultat. », et le champ reste affiché', async () => {
    jest.useFakeTimers();
    mockList = list([], { search: 'Rechercher une carte…' });
    await renderScreen();
    expect(screen.getByTestId('profile-list-empty').props.children).toBe('Aucune carte.');

    await fireEvent.changeText(screen.getByTestId('profile-list-search'), 'zzz');
    await act(async () => jest.advanceTimersByTime(300));

    expect(screen.getByTestId('profile-list-empty').props.children).toBe('Aucun résultat.');
    expect(screen.getByTestId('profile-list-search').props.value).toBe('zzz');
    expect(screen.getByTestId('profile-list-create')).toBeTruthy();
  });

  it('effacer la recherche redemande toute la liste', async () => {
    jest.useFakeTimers();
    mockList = list([item('7')], { search: 'Rechercher une carte…' });
    await renderScreen();

    await fireEvent.changeText(screen.getByTestId('profile-list-search'), 'visa');
    await act(async () => jest.advanceTimersByTime(300));
    await fireEvent.changeText(screen.getByTestId('profile-list-search'), '');
    await act(async () => jest.advanceTimersByTime(300));

    expect(searches()).toEqual(['', 'visa', '']);
  });

  describe('barre du bas, boutons de carte, compteur, filtres (décision 2026-11-19-contrat-reservations-logements-profil)', () => {
    it('« Accepter » demande confirmation puis envoie ; « Refuser » ouvre son formulaire lié à la demande', async () => {
      mockList = list([
        item('5', {
          edit: null,
          delete: null,
          actions: [
            {
              label: 'Accepter',
              style: 'primary',
              confirm: 'Accepter la demande de Marie ?',
              submission: { method: 'POST', endpoint: '/v1/bookings/5/accept', destructive: false, success: { action: 'back', message: 'Demande acceptée.' } },
              form: null,
            },
            { label: 'Refuser', style: 'destructive', confirm: null, submission: null, form: { form: 'offer.booking.refuse', record: '5' }, opens_in: 'modal' },
          ],
        }),
      ]);
      mockRequest.mockResolvedValue({ data: null });
      const alert = jest.spyOn(Alert, 'alert').mockImplementation((_title, _message, buttons?: AlertButton[]) => {
        buttons?.find((button) => button.text === 'Accepter')?.onPress?.();
      });
      await renderScreen();

      await fireEvent.press(screen.getByTestId('profile-list-action-5-primary'));
      expect(alert).toHaveBeenCalledWith('Accepter la demande de Marie ?', undefined, expect.any(Array));
      await waitFor(() => expect(mockRequest).toHaveBeenCalledWith('/v1/bookings/5/accept', expect.objectContaining({ method: 'POST' })));
      await waitFor(() => expect(currentToast()).toMatchObject({ message: 'Demande acceptée.', tone: 'success' }));
      expect(mockReload).toHaveBeenCalled();

      await fireEvent.press(screen.getByTestId('profile-list-action-5-destructive'));
      expect(router.push).toHaveBeenCalledWith({ pathname: '/forms/[form]', params: { form: 'offer.booking.refuse', record: '5' } });
    });

    it('le compteur n’ouvre rien ; le bouton du bas ouvre son formulaire', async () => {
      mockList = list([item('12', { counter: { label: '2 demandes en attente', list: 'offer.bookings.received', filter: { offer: '12', status: 'pending' } } })], {
        create: null,
        footer: { label: 'Ajouter un logement', form: 'offer.offer', link: null, opens_in: 'modal' },
      });
      await renderScreen();

      // Le compteur, pour information, n'ouvre rien (décision 2026-11-22-compteurs-non-lus-info).
      await fireEvent.press(screen.getByText('2 demandes en attente'));
      expect(router.push).not.toHaveBeenCalled();

      await fireEvent.press(screen.getByTestId('profile-list-footer-button'));
      expect(router.push).toHaveBeenLastCalledWith({ pathname: '/forms/[form]', params: { form: 'offer.offer' } });
    });

    it('plusieurs par ligne, comme l’accueil : la place de la photo réservée sans photo, chaque carte de la hauteur de sa ligne (décision 2026-12-01-cartes-en-colonnes-alignees)', async () => {
      mockList = list([item('1', { image: 'https://api.test/1.jpg', edit: null, delete: null }), item('2', { image: null, edit: null, delete: null })], { create: null, columns: 2 });
      await renderScreen();

      expect(screen.getByTestId('profile-list-item-2-photo-empty')).toBeTruthy();
      expect(StyleSheet.flatten(screen.getByTestId('profile-list-row-1').props.style)).toMatchObject({ flex: 1, flexDirection: 'column' });
      expect(StyleSheet.flatten(screen.getByTestId('profile-list-row-2').props.style)).toMatchObject({ flex: 1, flexDirection: 'column' });
    });

    it('une par ligne : sans photo, pas de place réservée', async () => {
      mockList = list([item('2', { image: null, edit: null, delete: null })], { create: null });
      await renderScreen();

      expect(screen.queryByTestId('profile-list-item-2-photo-empty')).toBeNull();
      expect(StyleSheet.flatten(screen.getByTestId('profile-list-row-2').props.style).flex).toBeUndefined();
    });

    it('le menu ⋮ du haut peut ouvrir la page d’un formulaire servi (« Ajouter » de « Mes offres », décision 2026-12-02-mes-offres-ajouter-en-menu)', async () => {
      mockList = list([item('1')], {
        create: null,
        header_actions: [{ label: 'Ajouter', style: 'default', confirm: null, submission: null, form: null, link: '/forms/offer.offer', opens_in: 'modal' }],
      });
      await renderScreen();

      await fireEvent.press(screen.getByTestId('profile-list-header-menu-toggle'));
      expect(screen.getByTestId('profile-list-header-menu-list')).toHaveTextContent('Ajouter');
      await fireEvent.press(screen.getByTestId('profile-list-header-menu-header-0'));

      expect(router.push).toHaveBeenCalledWith({ pathname: '/forms/[form]', params: { form: 'offer.offer' } });
    });

    it('servi `opens_in: page`, en vraie page, pas en modale (décision web 2026-12-19-routes-forms-et-pages)', async () => {
      mockList = list([item('1')], {
        create: null,
        header_actions: [{ label: 'Ajouter', style: 'default', confirm: null, submission: null, form: null, link: '/forms/offer.offer', opens_in: 'page' }],
        footer: { label: 'Devenir partenaire', form: 'partner.partner', link: null, opens_in: 'page' },
      });
      await renderScreen();

      await fireEvent.press(screen.getByTestId('profile-list-header-menu-toggle'));
      await fireEvent.press(screen.getByTestId('profile-list-header-menu-header-0'));
      expect(router.push).toHaveBeenCalledWith({ pathname: '/forms/page/[form]', params: { form: 'offer.offer' } });

      await fireEvent.press(screen.getByText('Devenir partenaire'));
      expect(router.push).toHaveBeenCalledWith({ pathname: '/forms/page/[form]', params: { form: 'partner.partner' } });
    });

    it('une pastille en dernier dans l’en-tête quand le serveur la sert (le statut d’un pack, décision web 2026-12-14-pastille-statut-pack)', async () => {
      mockList = list([item('1')], { create: null, heading: { title: 'Pack 5 offres', subtitle: '1/5 offres', tag: { label: 'En cours', tone: 'success' }, title_style: 'title', align: 'center' } });
      await renderScreen();

      expect(screen.getByTestId('profile-list-heading-tag')).toHaveTextContent('En cours');
    });

    it('un sous-titre servi sous le titre, dans la barre (le prix par mois d’un pack, décision web 2026-12-14-pack-sous-titre-barre)', async () => {
      mockList = list([item('1')], { create: null, subtitle: '1 500 FCFA par mois' });
      await renderScreen();

      expect(screen.getByTestId('back-header-subtitle')).toHaveTextContent('1 500 FCFA par mois');
    });

    it('ce dont parle la liste (`intro`) au-dessus de la recherche, l’intitulé en tête des items (décision web 2026-12-15-page-pack-infos-en-tete)', async () => {
      mockList = { ...list([item('1')], { create: null, intro: { title: 'Studios de Douala', subtitle: 'Pack 10 offres', tag: { label: 'En cours', tone: 'success' }, align: 'center' }, heading: { title: '1/10 offres', subtitle: null } }), search: 'Rechercher…' };
      await renderScreen();

      expect(screen.getAllByTestId(/^profile-list-(intro|search|heading)$/).map((node) => node.props.testID)).toEqual(['profile-list-intro', 'profile-list-search', 'profile-list-heading']);
      expect(screen.getByTestId('profile-list-intro-tag')).toHaveTextContent('En cours');
    });

    it('le menu ⋮ du haut peut ouvrir une liste servie dans un panneau (« Tarifs », décision 2026-12-04-tarifs-en-panneau)', async () => {
      mockList = list([item('1')], {
        create: null,
        header_actions: [{ label: 'Tarifs', style: 'default', confirm: null, submission: null, form: null, link: null, list: 'subscription.pricing.offer', filter: {}, opens_in: 'sheet' }],
      });
      await renderScreen();
      expect(screen.queryByTestId('profile-list-header-list')).toBeNull();

      await fireEvent.press(screen.getByTestId('profile-list-header-menu-toggle'));
      await fireEvent.press(screen.getByTestId('profile-list-header-menu-header-0'));

      // Le panneau de la liste, pas un écran.
      expect(screen.getByTestId('profile-list-header-list')).toHaveTextContent('subscription.pricing.offer:{}');
      expect(router.push).not.toHaveBeenCalled();
      // Fermé : plus de panneau, et la liste est relue (un pack pris depuis « Tarifs » se voit dans « Mes packs »).
      mockReload.mockClear();
      await fireEvent.press(screen.getByTestId('profile-list-header-list'));
      expect(screen.queryByTestId('profile-list-header-list')).toBeNull();
      expect(mockReload).toHaveBeenCalledTimes(1);
    });

    it('les vues à droite des étoiles quand l’API le demande (« Mes offres », décision 2026-12-02-mes-offres-adresse-vues)', async () => {
      mockList = list([item('1', { rating: { average: 4, count: 2 }, views: { count: 12, label: '12 vues', beside_rating: true }, detail: 'Rue des Palmiers, Douala, Cameroun' })], { create: null });
      await renderScreen();

      expect(within(screen.getByTestId('profile-list-item-1-stars-row')).getByTestId('profile-list-views-1')).toBeTruthy();
      expect(screen.getAllByTestId('profile-list-views-1')).toHaveLength(1);
      expect(screen.getByTestId('profile-list-detail-1')).toHaveTextContent('Rue des Palmiers, Douala, Cameroun');
    });

    it('la note et le nombre d’avis après les étoiles, puis les vues et les favoris (décision 2026-12-02-mes-offres-avis-favoris)', async () => {
      mockList = list([
        item('1', {
          rating: { average: 4.8, count: 12, show_count: true },
          views: { count: 40, label: '40 vues', beside_rating: true },
          saves: { count: 5, label: '5 favoris', beside_rating: true },
        }),
      ], { create: null });
      await renderScreen();

      const row = within(screen.getByTestId('profile-list-item-1-stars-row'));
      expect(row.getByTestId('profile-list-item-1-rating-count')).toHaveTextContent('4,8 (12)');
      expect(row.getByTestId('profile-list-views-1')).toBeTruthy();
      expect(row.getByTestId('profile-list-saves-1').props.accessibilityLabel).toBe('5 favoris');
    });

    it('une seule étoile quand l’API le demande, la note et le nombre d’avis après ; sinon les cinq (décision 2026-12-04-note-une-etoile)', async () => {
      mockList = list([
        item('1', { rating: { average: 4.8, count: 12, show_count: true, single_star: true } }),
        item('2', { rating: { average: 3.5, count: 2, show_count: true } }),
      ], { create: null });
      await renderScreen();

      const single = within(screen.getByTestId('profile-list-item-1-stars-row'));
      expect(single.getByTestId('profile-list-item-1-single-star')).toBeTruthy();
      expect(single.getByTestId('profile-list-item-1-rating-count')).toHaveTextContent('4,8 (12)');
      // La note reste lue en entier par l'accessibilité.
      expect(single.getByTestId('profile-list-item-1-rating').props.accessibilityLabel).toContain('4,8');
      expect(screen.queryByTestId('profile-list-item-2-single-star')).toBeNull();
    });

    it('les vues et les favoris en pastille, même sans note (décision 2026-12-02-pastilles-sans-note)', async () => {
      mockList = list([
        item('1', {
          rating: null,
          views: { count: 3, label: '3 vues', beside_rating: true },
          saves: { count: 0, label: 'Aucun favori', beside_rating: true },
        }),
      ], { create: null });
      await renderScreen();

      for (const id of ['profile-list-views-1', 'profile-list-saves-1']) {
        expect(StyleSheet.flatten(screen.getByTestId(id).props.style)).toMatchObject({ borderRadius: 10 });
      }
    });

    it('les clics en pastille après les vues, une main et le nombre (décision 2026-12-03-mes-partenaires-clics)', async () => {
      mockList = list([
        item('1', {
          image: 'https://api.test/logo.png',
          image_layout: 'side',
          views: { count: 63, label: '63 vues', beside_rating: true },
          clicks: { count: 3, label: '3 clics', beside_rating: true },
        }),
      ], { create: null });
      await renderScreen();

      expect(screen.getAllByTestId(/^profile-list-(views|clicks)-1$/).map((node) => node.props.testID)).toEqual(['profile-list-views-1', 'profile-list-clicks-1']);
      expect(screen.getByTestId('profile-list-clicks-1').props.accessibilityLabel).toBe('3 clics');
      expect(screen.getByTestId('profile-list-clicks-1-count')).toHaveTextContent('3');
      expect(StyleSheet.flatten(screen.getByTestId('profile-list-clicks-1').props.style)).toMatchObject({ borderRadius: 10 });
    });

    it('un compteur coloré servi « en bas » : avec les autres en bas de la carte, et le statut reste sur la photo (décision 2026-12-02-demandes-en-bas-de-carte)', async () => {
      mockList = list([
        item('1', {
          image: 'https://api.test/1.jpg',
          tag: { label: 'Publiée', tone: 'success', on_image: true },
          counters: [
            { label: '3 demandes en attente', list: 'notifications', filter: {}, link: '/notifications/filtered', tone: 'warning', at_bottom: true },
            { label: '3 notifications non lues', list: 'notifications', filter: {}, link: '/notifications/filtered' },
          ],
        }),
      ], { create: null });
      await renderScreen();

      const bottom = within(screen.getByTestId('profile-list-counters-1'));
      expect(bottom.getByTestId('profile-list-bottom-tag-1')).toHaveTextContent('3 demandes en attente');
      expect(bottom.getByText('3 notifications non lues')).toBeTruthy();
      expect(screen.getByText('Publiée')).toBeTruthy();
    });

    it('le bouton du bas lié à un enregistrement : son formulaire avec `record`, sur place si l’écran le demande (décision 2026-12-01-panneau-favoris-servi)', async () => {
      mockList = list([], { create: null, footer: { label: 'Créer une liste', form: 'offer.wishlist.create', link: null, record: '12', opens_in: 'modal' } });
      await renderScreen();

      await fireEvent.press(screen.getByTestId('profile-list-footer-button'));
      expect(router.push).toHaveBeenLastCalledWith({ pathname: '/forms/[form]', params: { form: 'offer.wishlist.create', record: '12' } });
    });

    it('le bouton du bas vers une liste servie l’ouvre (« Prendre un pack » en bas de « Mes packs » ouvre « Packs »)', async () => {
      mockList = list([], { create: null, footer: { label: 'Prendre un pack', form: null, link: '/lists/subscription.pricing.offer' } });
      await renderScreen();

      await fireEvent.press(screen.getByTestId('profile-list-footer-button'));
      expect(router.push).toHaveBeenLastCalledWith({ pathname: '/lists/[list]', params: { list: 'subscription.pricing.offer' } });
    });

    it('le bouton du bas servi `opens_in: sheet` : son formulaire dans un panneau, pas une page (décision web 2026-12-15-selecteur-dans-le-panneau)', async () => {
      const definition = jest.spyOn(formDefinition, 'useFormDefinition').mockReturnValue({ data: undefined, isLoading: true } as never);
      mockList = list([], { create: null, footer: { label: 'Ajouter des offres', form: 'subscription.pack.add', link: null, record: '4', opens_in: 'sheet' } });
      await renderScreen();

      await fireEvent.press(screen.getByTestId('profile-list-footer-button'));
      expect(router.push).not.toHaveBeenCalled();
      expect(definition).toHaveBeenCalledWith('subscription.pack.add', '4');
      definition.mockRestore();
    });

    it('dans un panneau, le bouton du bas ouvre son formulaire sur place, rien n’est poussé (décision 2026-12-01-panneau-favoris-servi)', async () => {
      mockList = list([], { create: null, footer: { label: 'Créer une liste', form: 'offer.wishlist.create', link: null, record: '12', opens_in: 'sheet' } });
      const onOpenForm = jest.fn();
      await renderScreen({ bare: true, onOpenForm });
      await fireEvent.press(screen.getByTestId('profile-list-footer-button'));
      expect(onOpenForm).toHaveBeenCalledWith({ form: 'offer.wishlist.create', record: '12' });
      expect(router.push).not.toHaveBeenCalled();
    });

    it('une carte dont le toucher envoie sa requête : la suite `close` ferme le panneau qui l’entoure, sinon le message seul (décision 2026-12-01-panneau-favoris-servi)', async () => {
      mockRequest.mockResolvedValue(undefined);
      const tap = {
        label: 'Été',
        style: 'default',
        confirm: null,
        submission: { method: 'PUT', endpoint: '/v1/offers/12/wishlists/4', destructive: false, success: { action: 'close', message: 'Enregistrée dans « Été ».' } },
        form: null,
        link: null,
      };
      mockList = list([item('4', { title: 'Été', edit: null, delete: null, tap })], { create: null });
      const close = jest.fn();
      const auth = { t: TEST_I18N.t, setUser: mockSetUser };
      await render(
        <I18nContext.Provider value={TEST_I18N}>
          <AuthContext.Provider value={auth as unknown as AuthContextValue}>
            <SuccessHandlersContext.Provider value={{ close }}>
              <ProfileListScreen list="offer.wishlist-picker" bare />
            </SuccessHandlersContext.Provider>
          </AuthContext.Provider>
        </I18nContext.Provider>,
      );

      expect(screen.getByTestId('profile-list-item-4').props.accessibilityRole).toBe('button');
      await act(async () => {
        await fireEvent.press(screen.getByTestId('profile-list-item-4'));
      });
      expect(mockRequest).toHaveBeenCalledWith('/v1/offers/12/wishlists/4', { method: 'PUT', body: {} });
      expect(close).toHaveBeenCalledWith('Enregistrée dans « Été ».');
      expect(router.push).not.toHaveBeenCalled();
    });

    it('hors d’un panneau, la suite `close` d’une carte affiche le message seul (décision 2026-12-01-panneau-favoris-servi)', async () => {
      mockRequest.mockResolvedValue(undefined);
      const tap = {
        label: 'Été',
        style: 'default',
        confirm: null,
        submission: { method: 'PUT', endpoint: '/v1/offers/12/wishlists/4', destructive: false, success: { action: 'close', message: 'Enregistrée dans « Été ».' } },
        form: null,
        link: null,
      };
      mockList = list([item('4', { title: 'Été', edit: null, delete: null, tap })], { create: null });
      await renderScreen();
      await act(async () => {
        await fireEvent.press(screen.getByTestId('profile-list-item-4'));
      });
      await waitFor(() => expect(currentToast()).toMatchObject({ message: 'Enregistrée dans « Été ».' }));
    });

    it('le bouton du bas peut ouvrir l’onglet Recherche (décision 2026-11-23-onglet-recherche) ; les filtres servis ouvrent l’écran des filtres', async () => {
      mockList = list([item('1')], {
        create: null,
        footer: { label: 'Rechercher un logement', form: null, link: '/search' },
        filters: [{ name: 'status', type: 'segmented', label: 'Statut', placeholder: null, help: null, required: false, default: 'any', options: [] }],
        filters_subtitle: 'Mes réservations',
      });
      await renderScreen();

      await fireEvent.press(screen.getByTestId('profile-list-footer-button'));
      expect(router.navigate).toHaveBeenCalledWith('/search');
      // Les filtres dans le panneau qui monte du bas (décision 2026-11-25-filtres-en-panneau).
      await fireEvent.press(screen.getByText('Filtres'));
      expect(screen.getByTestId('filter-sheet')).toBeTruthy();
      // Sous « Filtres », le titre servi d'une liste privée (décision web 2026-12-18-filtres-sous-titre-liste).
      expect(screen.getByTestId('filter-sheet-subtitle')).toHaveTextContent('Mes réservations');
    });

    it('un avis disposé comme sur la fiche : le prénom, les étoiles · la date, le commentaire (décision 2026-11-25-liste-avis-generique)', async () => {
      mockList = list([item('1', { title: 'Paul', subtitle: 'Bon rapport qualité-prix.', detail: '18 nov. 2026', rating: { average: 4, count: 1 }, layout: 'review' })]);
      await renderScreen();

      // La date formatée par le serveur, comme sur la fiche (décision 2026-11-25-dates-formatees-serveur).
      expect(screen.getByTestId('profile-list-detail-1').props.children).toBe('· 18 nov. 2026');
      expect(screen.getByTestId('profile-list-item-1-rating')).toBeTruthy();
      expect(screen.getByTestId('profile-list-subtitle-1').props.children).toBe('Bon rapport qualité-prix.');
      // Le commentaire en entier ; une ligne au-dessus seulement, sans marge intérieure.
      expect(screen.getByTestId('profile-list-subtitle-1').props.numberOfLines).toBeUndefined();
      expect(StyleSheet.flatten(screen.getByTestId('profile-list-row-1').props.style)).toMatchObject({ borderWidth: 0, borderTopWidth: 1, padding: 0 });
      // Pas les étoiles des autres cartes, en bas à droite.
      expect(screen.queryByTestId('profile-list-item-1-reviews')).toBeNull();
      // Sans `show_value` ni cadre (un serveur plus ancien), pas de chiffre après les étoiles.
      expect(screen.queryByTestId('profile-list-item-1-rating-value')).toBeNull();
    });

    it('un avis sans cadre avec `show_value` : la note en chiffre après les étoiles (décision web 2026-12-19-avis-note-toujours)', async () => {
      mockList = list([item('1', { title: 'Paul', subtitle: 'Parfait.', rating: { average: 4.5, count: 1, show_value: true }, layout: 'review' })]);
      await renderScreen();

      expect(screen.getByTestId('profile-list-item-1-rating-value')).toHaveTextContent('(4,5)');
    });

    it('un avis avec son auteur comme sur « Messages » : l’en-tête photo, nom, date (décision web 2026-12-10-avis-auteur-comme-messages)', async () => {
      mockList = list([
        item('1', { title: 'demo.visiteur1', subtitle: null, quote: 'Parfait.', detail: 'Studio', rating: { average: 5, count: 1 }, layout: 'review', framed: true, image_layout: 'avatar_inline', initials: '', date_text: 'hier' }),
      ]);
      await renderScreen();

      expect(screen.getByTestId('profile-list-item-1-inline-header')).toBeTruthy();
      // Le texte en citation, en italique et sur une ligne comme un message (décisions web 2026-12-10-avis-italique et
      // 2026-12-10-avis-une-ligne).
      expect(StyleSheet.flatten(screen.getByTestId('profile-list-quote-1').props.style)).toMatchObject({ fontStyle: 'italic' });
      expect(screen.getByTestId('profile-list-quote-1').props.numberOfLines).toBe(1);
      expect(screen.getByTestId('profile-list-date-1').props.children).toBe('hier');
      expect(screen.getByTestId('profile-list-item-1-rating')).toBeTruthy();
    });

    it('les grands nombres comme le serveur les abrège, « 1,2 K » (décision web 2026-12-29-nombres-en-k)', async () => {
      mockList = list([item('1', { rating: { average: 4.8, count: 1240, count_text: '1,2 K', show_count: true }, views: { count: 15300, count_text: '15,3 K', label: '15300 vues', beside_rating: true } })]);
      await renderScreen();

      expect(screen.getByTestId('profile-list-views-1-count')).toHaveTextContent('15,3 K');
      expect(screen.getByTestId('profile-list-item-1-rating-count')).toHaveTextContent(/\(1,2 K\)$/);
    });

    it('un avis servi en entier (`quote_full`) n’est pas coupé (décision web 2026-12-29-avis-en-entier)', async () => {
      mockList = list([item('1', { title: 'Paul', quote: 'Un long commentaire.', quote_full: true, rating: { average: 5, count: 1 }, layout: 'review' })]);
      await renderScreen();

      expect(screen.getByTestId('profile-list-quote-1').props.numberOfLines).toBeUndefined();
    });

    it('la réponse servie sous un avis ; sans réponse, rien (contrat web 2026-12-29-repondre-publiquement-a-un-avis)', async () => {
      const review = { title: 'Paul', quote: 'Bruyant.', quote_full: true, rating: { average: 2, count: 1 }, layout: 'review' as const };
      mockList = list([item('1', { ...review, reply: { title: "Réponse de l'annonceur · 3 janv. 2027", text: 'Les travaux sont finis.' } }), item('2', review)]);
      await renderScreen();

      expect(screen.getByTestId('profile-list-reply-1')).toHaveTextContent("Réponse de l'annonceur · 3 janv. 2027Les travaux sont finis.");
      expect(screen.queryByTestId('profile-list-reply-2')).toBeNull();
    });

    it('un avis avec sa ligne mise en avant : sous le titre, avant la note (décision web 2026-12-10-vos-avis-carte)', async () => {
      mockList = list([item('1', { title: 'Studio', subtitle: null, highlight: 'Séjour du 10 oct. au 13 oct.', detail: '10 déc. 2026', quote: 'Parfait.', rating: { average: 5, count: 1 }, layout: 'review', framed: true })]);
      await renderScreen();

      expect(screen.getByTestId('profile-list-highlight-1').props.children).toBe('Séjour du 10 oct. au 13 oct.');
      expect(screen.getByTestId('profile-list-detail-1').props.children).toBe('· 10 déc. 2026');
      // La note en chiffre après les étoiles (décision web 2026-12-10-avis-note-chiffre).
      expect(screen.getByTestId('profile-list-item-1-rating-value')).toHaveTextContent('(5)');
    });

    it('un avis servi `framed` : dans une carte, avec son cadre (décision web 2026-12-10-avis-en-cartes)', async () => {
      mockList = list([item('1', { title: 'Studio', subtitle: 'Parfait.', rating: { average: 5, count: 1 }, layout: 'review', framed: true })]);
      await renderScreen();

      expect(StyleSheet.flatten(screen.getByTestId('profile-list-row-1').props.style)).toMatchObject({ borderWidth: 1 });
    });

    it('la note en tête de la liste des avis au style du titre de la fiche (décision 2026-11-25-liste-avis-note-style-titre-fiche)', async () => {
      const size = () => (StyleSheet.flatten(screen.getByTestId('profile-list-heading-title').props.style) as { fontSize?: number }).fontSize ?? 0;
      mockList = list([item('1')], { heading: { title: '4,7', subtitle: '3 avis' } });
      await renderScreen();
      const small = size();

      mockList = list([item('1')], { heading: { title: '4,7', subtitle: '3 avis' } });
      await renderScreen({ headingType: 'subtitle' });
      expect(size()).toBeGreaterThan(small);
    });

    it('un filtre servi en haut : des boutons au-dessus de la recherche, hors du lien « Filtres » ; un toucher le choisit (décision web 2026-12-10-avis-filtre-en-haut)', async () => {
      const view = {
        name: 'view',
        type: 'segmented',
        label: 'Afficher',
        placeholder: null,
        help: null,
        required: true,
        default: 'pending',
        placement: 'top',
        options: [
          { value: 'pending', label: 'Avis en attente' },
          { value: 'given', label: 'Vos avis' },
          { value: 'received', label: 'Avis sur vous' },
        ],
      } as FormFieldDefinition;
      mockList = list([item('1')], { search: 'Rechercher…', filters: [view] });
      await renderScreen();

      expect(screen.queryByText('Filtres')).toBeNull();
      // Une ligne qui défile de côté si les boutons ne tiennent pas.
      expect(screen.getByTestId('list-filter-buttons-view').props.horizontal).toBe(true);
      expect(screen.getByTestId('list-filter-button-view-pending').props.accessibilityState).toMatchObject({ selected: true });
      await act(async () => fireEvent.press(screen.getByTestId('list-filter-button-view-received')));
      expect(screen.getByTestId('list-filter-button-view-received').props.accessibilityState).toMatchObject({ selected: true });
      expect(screen.getByTestId('list-filter-button-view-pending').props.accessibilityState).toMatchObject({ selected: false });
    });

    it('seulement des filtres cachés (l’offre des avis) : pas de lien « Filtres » (décision 2026-11-25-liste-avis-generique)', async () => {
      mockList = list([item('1')], {
        filters: [{ name: 'offer', type: 'hidden', label: null, placeholder: null, help: null, required: false, default: null, options: [] }],
      });
      await renderScreen();

      expect(screen.queryByText('Filtres')).toBeNull();
    });

    it('l’image en entier quand l’API le demande, remplie sinon (décision 2026-11-24-mes-partenaires-logo-entier)', async () => {
      mockList = list([item('1', { image: 'https://api.test/logo.png', image_fit: 'contain' }), item('2', { image: 'https://api.test/photo.jpg' })]);
      await renderScreen();

      expect(screen.getByTestId('profile-list-item-1-photo').props.contentFit).toBe('contain');
      // Sans cadre, comme une photo de « Mes logements » (décision 2026-11-24-logo-entier-sans-cadre).
      expect(screen.queryByTestId('profile-list-item-1-photo-frame')).toBeNull();
      expect(screen.getByTestId('profile-list-item-2-photo').props.contentFit).toBe('cover');
    });

    it('l’image en petit à gauche quand l’API le demande ; le statut seul sur sa ligne, toute la largeur jusqu’au menu flottant (décisions 2026-11-24-mes-partenaires-comme-partenaires et 2026-12-03-statut-ligne-entiere)', async () => {
      mockList = { ...list([item('1', { image: 'https://api.test/logo.png', image_fit: 'contain', image_layout: 'side', tag: { label: 'En ligne jusqu’au 1 févr. 2027', tone: 'success' } })]), menu: true };
      await renderScreen();

      expect(screen.getByTestId('profile-list-item-1-side-photo').props.contentFit).toBe('contain');
      expect(screen.queryByTestId('profile-list-item-1-photo')).toBeNull();
      // Le statut hors de la colonne de droite : sur sa ligne, au-dessus de l'image et du texte.
      expect(screen.getByTestId('profile-list-body-1')).not.toHaveTextContent('En ligne');
      expect(screen.getAllByTestId(/^profile-list-(tags|item)-1$/).map((node) => node.props.testID)).toEqual(['profile-list-tags-1', 'profile-list-item-1']);
      expect(StyleSheet.flatten(screen.getByTestId('profile-list-row-1').props.style).flexDirection).toBe('column');
      // À la hauteur du menu ⋮ (32), qui flotte à droite : le statut s'arrête avant lui ; le texte, dessous, a toute la largeur.
      expect(StyleSheet.flatten(screen.getByTestId('profile-list-tags-1').props.style)).toMatchObject({ minHeight: 32, alignItems: 'center', paddingRight: 40 });
      expect(StyleSheet.flatten(screen.getByTestId('profile-list-menu-1').props.style)).toMatchObject({ position: 'absolute', top: 8, right: 8 });
      expect(StyleSheet.flatten(screen.getByTestId('profile-list-item-1').props.style).paddingRight).toBeUndefined();
    });

    it('sans image, un cadre gris et une icône d’image vide à sa place (décision 2026-12-03-logo-vide-icone)', async () => {
      mockList = list([item('1', { image: null, image_layout: 'side' })]);
      await renderScreen();

      // Décoratif : caché aux lecteurs d'écran, qui lisent le nom.
      const empty = screen.getByTestId('profile-list-item-1-side-empty', { includeHiddenElements: true });
      expect(StyleSheet.flatten(empty.props.style)).toMatchObject({ borderWidth: 1 });
      expect(StyleSheet.flatten(empty.props.style).backgroundColor).toBeUndefined();
    });

    it('le sous-titre coupé au nombre de lignes demandé par l’API (décision 2026-11-24-mes-partenaires-cartes)', async () => {
      mockList = list([item('1', { subtitle: 'Une longue description', subtitle_lines: 1 }), item('2')]);
      await renderScreen();

      expect(screen.getByTestId('profile-list-subtitle-1').props.numberOfLines).toBe(1);
      expect(screen.getByTestId('profile-list-subtitle-2').props.numberOfLines).toBeUndefined();
    });

    it('le statut en pastille de couleur', async () => {
      mockList = list([item('3', { tag: { label: 'En attente', tone: 'warning' } }), item('4')]);
      await renderScreen();

      expect(screen.getByTestId('profile-list-tag-3')).toHaveTextContent('En attente');
      expect(StyleSheet.flatten(screen.getByTestId('profile-list-tag-3').props.style)).toMatchObject({ backgroundColor: '#E8890C' });
      expect(screen.queryByTestId('profile-list-tag-4')).toBeNull();
    });

    it('le message du membre sur la carte, en italique', async () => {
      mockList = list([item('3', { quote: 'Je viens pour le travail.', subtitle: 'Sous-titre gris' }), item('4')]);
      await renderScreen();

      expect(screen.getByTestId('profile-list-quote-3')).toHaveTextContent('Je viens pour le travail.');
      // Sans date, rien sous le message.
      expect(screen.queryByTestId('profile-list-date-3')).toBeNull();
      // Une ligne, puis « … », en italique, sans citation (décisions 2026-11-22-demandes-dernier-message et
      // 2026-11-22-demandes-message-italique).
      const message = screen.getByTestId('profile-list-quote-3');
      expect(message.props.numberOfLines).toBe(1);
      expect(StyleSheet.flatten(message.props.style).fontStyle).toBe('italic');
      // En gris, comme le sous-titre (décision 2026-11-22-demandes-message-gris).
      expect(StyleSheet.flatten(message.props.style).color).toBe(StyleSheet.flatten(screen.getByText('Sous-titre gris').props.style).color);
      expect(screen.queryByTestId('profile-list-quote-4')).toBeNull();
    });
  });

  describe('une action qui envoie un code : la page du code (décision 2026-11-28-app-page-du-code)', () => {
    const challenge = { challenge: 'c-phone', channel: 'sms', destination: '+41 ••• 67' };
    const verify = {
      label: 'Vérifier',
      style: 'primary' as const,
      confirm: null,
      submission: { method: 'POST', endpoint: '/v1/auth/me/phones/3/verify', destructive: false, success: { action: 'back', message: 'Numéro vérifié.' } },
      form: null,
      link: null,
    };

    afterEach(async () => {
      await act(async () => settleCodePage(null));
    });

    it('carte : le défi ouvre la page du code ; le code validé, retour à la liste, le message servi et la liste rechargée', async () => {
      mockList = list([item('3', { edit: null, delete: null, actions: [verify] })]);
      mockRequest.mockResolvedValue(challenge);
      const user = { id: 1, phone_verified: true };
      jest.mocked(verificationService.verify).mockResolvedValue({ kind: 'user', user } as never);
      await renderScreen();

      await fireEvent.press(screen.getByTestId('profile-list-action-3-primary'));
      await waitFor(() => expect(isCodePageOpen()).toBe(true));
      expect(mockRequest).toHaveBeenCalledWith('/v1/auth/me/phones/3/verify', expect.objectContaining({ method: 'POST' }));
      // Une page, pas un panneau : « Code de confirmation », la croix ; le formulaire générique du code, pour ce défi ;
      // pas encore de message (le renvoi est servi avec le formulaire du code : test de CodeScreen).
      expect(router.push).toHaveBeenCalledWith('/forms/code');
      expect(screen.queryByTestId('code-sheet')).toBeNull();
      expect(screen.getByText('Code de confirmation')).toBeTruthy();
      expect(within(screen.getByTestId('code-step')).getByTestId('params-auth.code')).toHaveTextContent('c-phone');
      expect(currentToast()).toBeNull();
      mockReload.mockClear();

      await fireEvent.press(screen.getByTestId('submit-auth.code'));

      expect(verificationService.verify).toHaveBeenCalledWith(challenge, '123456', 'iPhone');
      expect(mockSetUser).toHaveBeenCalledWith(user);
      expect(router.back).toHaveBeenCalledTimes(1);
      await waitFor(() => expect(currentToast()).toMatchObject({ message: 'Numéro vérifié.', tone: 'success' }));
      expect(mockReload).toHaveBeenCalled();
      expect(isCodePageOpen()).toBe(false);
      expect(screen.queryByTestId('code-step')).toBeNull();
    });

    it('carte : la croix ferme la page sans valider, pas de message, la liste rechargée', async () => {
      mockList = list([item('3', { edit: null, delete: null, actions: [verify] })]);
      mockRequest.mockResolvedValue(challenge);
      await renderScreen();

      await fireEvent.press(screen.getByTestId('profile-list-action-3-primary'));
      await waitFor(() => expect(isCodePageOpen()).toBe(true));
      mockReload.mockClear();
      // La seule croix : celle de la page du code (la liste n'en a pas).
      await fireEvent.press(screen.getByTestId('back-header-close'));

      await waitFor(() => expect(isCodePageOpen()).toBe(false));
      expect(router.back).toHaveBeenCalledTimes(1);
      expect(screen.queryByTestId('code-step')).toBeNull();
      expect(verificationService.verify).not.toHaveBeenCalled();
      expect(currentToast()).toBeNull();
      await waitFor(() => expect(mockReload).toHaveBeenCalled());
    });

    it('menu du haut : le défi ouvre la page du code ; le code validé, le message et le rechargement', async () => {
      mockList = list([item('3')], { header_actions: [{ ...verify, label: 'Vérifier tout', submission: { ...verify.submission, success: { action: 'profile', message: 'Fait.' } } }] });
      mockRequest.mockResolvedValue(challenge);
      jest.mocked(verificationService.verify).mockResolvedValue({ kind: 'user', user: { id: 1 } } as never);
      await renderScreen();

      await fireEvent.press(screen.getByTestId('profile-list-header-menu-toggle'));
      await fireEvent.press(screen.getByTestId('profile-list-header-menu-header-0'));
      await waitFor(() => expect(isCodePageOpen()).toBe(true));
      expect(router.push).toHaveBeenCalledWith('/forms/code');
      expect(currentToast()).toBeNull();
      mockReload.mockClear();

      await fireEvent.press(screen.getByTestId('submit-auth.code'));

      await waitFor(() => expect(currentToast()).toMatchObject({ message: 'Fait.', tone: 'success' }));
      expect(mockReload).toHaveBeenCalled();
      // Le seul retour : celui de la page du code (la suite « profile » ne ferme pas la liste).
      expect(router.back).toHaveBeenCalledTimes(1);
    });
  });
});

