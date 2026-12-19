import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import { currentToast } from '@/shared/components/Toast';
import { TEST_I18N } from '@/shared/i18n/test-messages';
import { I18nContext } from '@/shared/i18n/I18nContext';

import { NotificationDetailScreen } from '../screens/NotificationDetailScreen';
import { partnerService } from '@/features/partner/services/PartnerService';

import { notificationService } from '../services/NotificationService';
import type { AppNotification } from '../types';

import { offerService } from '@/features/offer/services/OfferService';

jest.mock('@/shared/config', () => ({ API_URL: 'http://api.test' }));
// L'icône, rendue comme une vue qui garde son nom et son testID.
jest.mock('expo-symbols', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');

  return { SymbolView: (props: { testID?: string; name: unknown }) => <View testID={props.testID} {...({ name: props.name } as object)} /> };
});
jest.mock('expo-router', () => ({ router: { back: jest.fn(), push: jest.fn(), canGoBack: () => true }, useFocusEffect: jest.fn(), useRootNavigationState: () => undefined, useNavigationContainerRef: () => ({ getRootState: () => undefined, dispatch: jest.fn() }) }));
jest.mock('react-native-safe-area-context', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');

  return { SafeAreaView: View, SafeAreaProvider: View, useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }) };
});
jest.mock('@/features/auth/hooks/useAuth', () => ({ useAuth: () => ({ user: { id: 1 } }) }));
// Le formulaire du profil : un bouton qui l'envoie ; son titre, servi par sa définition.
// Un formulaire servi : celui d'un membre si un test le donne (décision 2026-12-05-membre-formulaire-servi), sinon un titre.
let mockMemberForm: unknown = null;
const mockUseFormDefinition = jest.fn((name: string) => ({ data: name === 'partner.member' && mockMemberForm ? mockMemberForm : { title: 'Modifier la demande de séjour' }, refetch: jest.fn().mockResolvedValue(undefined) }));
jest.mock('@/features/form/hooks/useFormDefinition', () => ({ useFormDefinition: (...args: [string]) => mockUseFormDefinition(...args) }));
jest.mock('@/features/auth/screens/ProfileFormScreen', () => {
  const { Pressable, Text } = jest.requireActual<typeof import('react-native')>('react-native');

  return {
    profileContentStyle: {},
    formTitle: (definition?: { title?: string }) => definition?.title ?? '',
    ProfileForm: ({ form, record, onDone }: { form: string; record?: string; onDone: (success: { action: string; message: string }) => void }) => (
      <Pressable testID="profile-form" onPress={() => onDone({ action: 'back', message: 'Demande modifiée.' })}>
        <Text>{`${form}:${record}`}</Text>
      </Pressable>
    ),
  };
});

const { router, useFocusEffect } = jest.requireMock<{ router: { push: jest.Mock }; useFocusEffect: jest.Mock }>('expo-router');

const NOTIFICATION: AppNotification = {
  id: 'n1',
  title: 'Demande de logement',
  tag: { label: 'En attente', tone: 'warning' },
  body: 'Paul Etoa demande un séjour pour « Studio photos ».',
  actor: { id: '37', name: 'Paul Etoa', initials: 'PE', photo: null, online: true, link: '/members/37', opens_in: 'sheet' },
  summary: 'demande un séjour pour « Studio photos ».',
  message: 'Tournage d’un clip.',
  link: '/lists/offer.bookings.received',
  links: [],
  text_links: [
    { text: 'Paul Etoa', link: '/members/37', opens_in: 'sheet' },
    { text: 'Studio photos', link: '/offers/22' },
  ],
  link_label: 'Traiter la demande',
  heading: { title: 'Studio photos', subtitle: 'Location meublée · Studio', link: '/offers/22' },
  booking: {
    id: '9', offer_id: '22', type: 'stay', status: 'pending', check_in: '2026-12-01', check_out: '2026-12-04', guests: 2,
    offer: { title: 'Studio photos', rental_type: 'Location meublée', property_type: 'Studio' },
    composed_title: 'Location meublée · Studio',
    lines: [
      { key: 'member', label: 'Membre', value: 'Léa Membre', link: '/members/5', opens_in: 'sheet' },
      { key: 'email', label: 'E-mail', value: 'lea@example.test' },
      { key: 'guests', label: 'Personnes', value: '2' },
      { key: 'arrival', label: 'Arrivée', value: '1 déc. 2026 à partir de 14:00' },
      { key: 'departure', label: 'Départ', value: '4 déc. 2026 au plus tard à 11:00' },
      { key: 'days', label: 'Durée', value: '3 jours' },
      { key: 'price', label: 'Prix', value: '85 000 FCFA / jour' },
      { key: 'total', label: 'Total', value: '255 000 FCFA' },
    ],
  },
  menu: [{ key: 'info', label: 'Info', link: null }],
  read: false,
  created_at: '2026-11-19T20:00:00Z',
  date: 'hier à 20:00',
  stamp: 'jeudi 19 novembre 2026 20:00',
};

// Le cache du test affiché : vidé avant de rendre les vrais services, pour qu'aucune requête encore en
// cours ne parte vers l'API une fois les doublures retirées.
let client: QueryClient | null = null;

async function show() {
  client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  await render(
    <QueryClientProvider client={client}>
      <I18nContext.Provider value={TEST_I18N}>
        <NotificationDetailScreen id="n1" />
      </I18nContext.Provider>
    </QueryClientProvider>,
  );
}

describe('NotificationDetailScreen', () => {
  beforeEach(() => {
    mockMemberForm = null;
    jest.clearAllMocks();
    jest.spyOn(notificationService, 'conversation').mockResolvedValue(NOTIFICATION);
  });
  afterEach(async () => {
    await client?.cancelQueries();
    client?.clear();
    client = null;
    jest.restoreAllMocks();
  });

  it('une conversation longue : remonter près du haut charge les messages précédents au-dessus, une fois par page (décision 2026-12-09-conversation-par-pages-et-mes-offres)', async () => {
    const actor = { id: '37', name: 'Membre', initials: 'ME', photo: null, online: false, link: '/members/37', opens_in: 'sheet' };
    const step = (id: string, message: string) => ({ id, label: 'Message', actor, message, created_at: '2026-11-20T09:00:00Z', stamp: '20 nov. 2026 09:00' });
    jest.spyOn(notificationService, 'conversation').mockResolvedValue({
      ...NOTIFICATION,
      history: [step('51', 'Le plus récent')],
      history_more: { label: 'Voir les messages précédents', link: '/v1/conversations/c1/history?before=51' },
    });
    // La page précédente répète une ligne déjà affichée : elle ne l'est qu'une fois.
    const older = jest.spyOn(notificationService, 'olderHistory').mockResolvedValue({ history: [step('1', 'Le premier'), step('51', 'Le plus récent')], history_more: null });
    await show();
    const scroll = await screen.findByTestId('notification-detail-scroll');

    // Rien avant que le lecteur ait remonté lui-même ; pas de bouton.
    await fireEvent.scroll(scroll, { nativeEvent: { contentOffset: { y: 0 } } });
    expect(older).not.toHaveBeenCalled();
    expect(screen.queryByText('Voir les messages précédents')).toBeNull();

    await fireEvent(scroll, 'scrollBeginDrag');
    await act(async () => {
      fireEvent.scroll(scroll, { nativeEvent: { contentOffset: { y: 10 } } });
      fireEvent.scroll(scroll, { nativeEvent: { contentOffset: { y: 5 } } });
    });

    expect(older).toHaveBeenCalledTimes(1);
    expect(older).toHaveBeenCalledWith('/v1/conversations/c1/history?before=51');
    await screen.findByText('Le premier');
    expect(screen.getAllByText('Le plus récent')).toHaveLength(1);
  });

  it('le suivi comme une conversation : l’autre à gauche, le lecteur à droite, sans photo, nom ni date (décisions 2026-11-20-suivi-conversation, 2026-12-09-fil-sans-toi et 2026-12-09-fil-entete-auteur)', async () => {
    jest.spyOn(notificationService, 'conversation').mockResolvedValue({
      ...NOTIFICATION,
      history: [
        { id: 's1', label: 'Demande envoyée', actor: { id: '37', name: 'Membre', initials: 'ME', photo: null, online: false, link: '/members/37', opens_in: 'sheet' }, message: 'Bonjour !', created_at: '2026-11-20T09:00:00Z', stamp: '20 nov. 2026 09:00', edited: true },
        { id: 's2', label: 'Demande acceptée', actor: { id: '4', name: 'Propriétaire', initials: 'PR', photo: null, online: false, link: '/members/4', opens_in: 'sheet' }, message: null, created_at: '2026-11-20T10:00:00Z', stamp: '20 nov. 2026 10:00' },
        // Le lecteur (compte 1) : sans nom ni photo.
        { id: 's3', label: 'Demande annulée', actor: { id: '1', name: 'Moi Même', initials: 'MM', photo: null, online: false, link: '/members/1', opens_in: 'sheet' }, message: null, created_at: '2026-11-20T11:00:00Z', stamp: '20 nov. 2026 11:00', delivery: 'delivered' },
      ],
    });
    await show();

    expect(await screen.findByTestId('notification-history-0-actor')).toHaveTextContent('Membre');
    expect(screen.getByTestId('notification-history-0-message')).toHaveTextContent('Bonjour !');
    // Une étape modifiée : « Modifié » avant sa date ; les autres, la date seule (décision 2026-11-21-etape-modifiee-date).
    expect(screen.getByTestId('notification-history-0-date')).toHaveTextContent(/^Modifié /);
    expect(screen.getByTestId('notification-history-1-date')).not.toHaveTextContent(/Modifié/);
    // Sans message : le libellé de l'étape.
    expect(screen.getByTestId('notification-history-1-message')).toHaveTextContent('Demande acceptée');
    expect(StyleSheet.flatten(screen.getByTestId('notification-history-0').props.style)).toMatchObject({ alignSelf: 'flex-start' });
    // L'autre partie à gauche, même le propriétaire ; le lecteur à droite.
    expect(StyleSheet.flatten(screen.getByTestId('notification-history-1').props.style)).toMatchObject({ alignSelf: 'flex-start' });
    expect(StyleSheet.flatten(screen.getByTestId('notification-history-2').props.style)).toMatchObject({ alignSelf: 'flex-end' });
    // Les coches après la date d'une étape du lecteur seulement (décision 2026-11-20-coches-lecture).
    expect(screen.getByTestId('notification-history-2-delivery-delivered').props.accessibilityLabel).toBe('Reçue');
    expect(screen.queryByTestId('notification-history-1-delivery-sent')).toBeNull();
    // Le nom ouvre la page du membre.
    // Le lien sur le nom seul (décision 2026-11-22-liens-sur-le-texte).
    expect(StyleSheet.flatten(screen.getByTestId('notification-history-0-actor').props.style)).toMatchObject({ alignSelf: 'flex-start' });
    // Dans un panneau, sans ses biens (décision web 2026-12-12-profil-en-panneau-fil).
    const member = jest.spyOn(offerService, 'member').mockResolvedValue({ title: 'Profil', name: 'Membre', initials: 'ME', photo: null, since: '', description: null, facts: [], offers: null });
    await fireEvent.press(screen.getByTestId('notification-history-0-actor'));
    expect(await screen.findByTestId('member-sheet')).toBeTruthy();
    expect(member).toHaveBeenLastCalledWith('37', true);
    expect(router.push).not.toHaveBeenCalledWith('/members/37');
    await fireEvent.press(screen.getByTestId('member-sheet-close'));
    await fireEvent.press(screen.getByTestId('notification-history-1-actor'));
    await screen.findByTestId('member-sheet');
    expect(member).toHaveBeenLastCalledWith('4', true);
    await fireEvent.press(screen.getByTestId('member-sheet-close'));
    // Les autres : leur photo en petit (ici leurs initiales), leur nom et la date dessous ; le lecteur : ni photo ni nom,
    // sa date et ses coches en bas (décisions 2026-12-09-fil-entete-auteur et 2026-12-09-fil-date-sur-les-siens).
    expect(screen.getByTestId('notification-history-0-avatar')).toHaveTextContent('ME');
    expect(screen.getByTestId('notification-history-1-avatar')).toHaveTextContent('PR');
    expect(screen.getByTestId('notification-history-0-header')).toHaveTextContent(/Membre.*Modifié/);
    expect(screen.queryByTestId('notification-history-2-actor')).toBeNull();
    expect(screen.getByTestId('notification-history-2-date')).toHaveTextContent('20 nov. 2026 11:00');
    expect(screen.queryByText('Toi')).toBeNull();
    expect(screen.queryByText('Moi Même')).toBeNull();
    expect(screen.queryByTestId('notification-history-2-avatar')).toBeNull();
    // Le message et la date de la notification ouverte sont dans la conversation.
    expect(screen.queryByTestId('notification-detail-message')).toBeNull();
  });

  it('la barre du haut : le titre de l’en-tête ; plus de zone fixe, la page n’est que le fil ; ouverte, elle est marquée lue', async () => {
    await show();

    // Dans la barre du haut, le titre de l'en-tête (décision 2026-11-27-page-titre-entete), à la place de « Notification ».
    await waitFor(() => expect(screen.getByTestId('back-header-title')).toHaveTextContent('Studio photos'));
    expect(screen.queryByText('Notification')).toBeNull();
    // Plus de zone fixe en haut : ni pastille, ni en-tête, ni lignes, ni « Voir plus » (décision 2026-11-27-detail-sans-zone-fixe).
    expect(screen.queryByTestId('notification-detail-head')).toBeNull();
    expect(screen.queryByTestId('notification-detail-tag')).toBeNull();
    expect(screen.queryByTestId('notification-detail-heading-title')).toBeNull();
    expect(screen.queryByTestId('notification-detail-line-member')).toBeNull();
    expect(screen.queryByTestId('notification-detail-more')).toBeNull();
    expect(screen.queryByTestId('notification-detail-actor')).toBeNull();
    expect(screen.queryByTestId('notification-detail-avatar-online')).toBeNull();
    // Sans suivi : le message, entier, puis la date à droite.
    expect(screen.getByText('Tournage d’un clip.').props.numberOfLines).toBeUndefined();
    expect(StyleSheet.flatten(screen.getByTestId('notification-detail-date').props.style)).toMatchObject({ textAlign: 'right' });
    expect(screen.queryByTestId('notification-history')).toBeNull();
    expect(notificationService.conversation).toHaveBeenCalledWith('n1');
  });

  it('« Info » : le titre servi en style « titre » est en grand, comme celui d’une liste (le nom d’un pack)', async () => {
    jest.spyOn(notificationService, 'conversation').mockResolvedValue({ ...NOTIFICATION, heading: { title: 'Studios de Douala', subtitle: '1/5 offres', link: null, title_style: 'title' } });
    await show();

    await fireEvent.press(await screen.findByTestId('notification-detail-menu-toggle'));
    await fireEvent.press(screen.getByTestId('notification-detail-menu-info'));
    expect(StyleSheet.flatten(screen.getByTestId('notification-detail-info-title').props.style)).toMatchObject({ fontSize: 18, fontWeight: '700', textAlign: 'center' });
  });

  it('le menu ⋮ de la barre du haut : « Info » ouvre un panneau titré « Info », l’en-tête et toutes les lignes (décision 2026-11-27-notification-menu-info)', async () => {
    await show();

    expect(screen.queryByTestId('notification-detail-menu-list')).toBeNull();
    await fireEvent.press(await screen.findByTestId('notification-detail-menu-toggle'));
    expect(screen.getByTestId('notification-detail-menu-info')).toHaveTextContent('Info');
    // Un toucher ailleurs ferme le menu.
    await fireEvent.press(screen.getByTestId('notification-detail-menu-backdrop', { includeHiddenElements: true }));
    expect(screen.queryByTestId('notification-detail-menu-list')).toBeNull();

    await fireEvent.press(screen.getByTestId('notification-detail-menu-toggle'));
    await fireEvent.press(screen.getByTestId('notification-detail-menu-info'));
    expect(screen.queryByTestId('notification-detail-menu-list')).toBeNull();
    // Titré du libellé de son entrée du menu (décision 2026-11-27-info-titre-du-menu).
    expect(screen.getByTestId('notification-detail-info-header')).toHaveTextContent('Info');
    expect(screen.getByTestId('notification-detail-info-title')).toHaveTextContent('Studio photos');
    expect(screen.getByTestId('notification-detail-info-subtitle')).toHaveTextContent('Location meublée · Studio');
    // La pastille, le titre et le sous-titre centrés (décision 2026-11-27-info-entete-centre).
    expect(StyleSheet.flatten(screen.getByTestId('notification-detail-tag-row').props.style)).toMatchObject({ justifyContent: 'center' });
    expect(StyleSheet.flatten(screen.getByTestId('notification-detail-info-title').props.style)).toMatchObject({ textAlign: 'center', alignSelf: 'center' });
    // À la taille du titre des pages, le sous-titre juste dessous (décision web 2026-12-09-info-titre-compact).
    expect(StyleSheet.flatten(screen.getByTestId('notification-detail-info-title').props.style)).toMatchObject({ fontSize: 14, fontWeight: 700 });
    expect(StyleSheet.flatten(screen.getByTestId('notification-detail-info-title-block').props.style)).toMatchObject({ gap: 2 });
    expect(StyleSheet.flatten(screen.getByTestId('notification-detail-info-subtitle').props.style)).toMatchObject({ textAlign: 'center' });
    expect(screen.getByTestId('notification-detail-info-line-total-value')).toHaveTextContent('255 000 FCFA');
    expect(screen.getAllByTestId(/^notification-detail-info-line-[a-z]+$/)).toHaveLength(8);
    // La pastille du statut, en tête ; une demande : ni texte, ses lignes dans l'ordre servi.
    expect(screen.getByTestId('notification-detail-tag')).toHaveTextContent('En attente');
    expect(screen.queryByTestId('notification-detail-text')).toBeNull();
    const keys = ['guests', 'arrival', 'departure', 'days', 'price', 'total'];
    const json = JSON.stringify(screen.toJSON());
    expect(keys.map((key) => json.indexOf(`"notification-detail-info-line-${key}"`))).toEqual([...keys.map((key) => json.indexOf(`"notification-detail-info-line-${key}"`))].sort((a, b) => a - b));
    // « Arrivée : », une espace insécable avant les deux-points (décision 2026-11-22-detail-libelles-deux-points).
    expect(screen.getByTestId('notification-detail-info-line-arrival-label').props.children).toBe('Arrivée\u00a0:');
    expect(StyleSheet.flatten(screen.getByTestId('notification-detail-info-line-arrival').props.style)).toMatchObject({ alignItems: 'flex-start' });
    expect(StyleSheet.flatten(screen.getByTestId('notification-detail-info-line-total-value').props.style)).toMatchObject({ fontWeight: '700' });
    expect(screen.getByTestId('notification-detail-info-line-email-value')).toHaveTextContent('lea@example.test');
    // Le nom du logement ouvre sa fiche, le panneau fermé.
    expect(screen.getByTestId('notification-detail-info-title').props.accessibilityRole).toBe('link');
    await fireEvent.press(screen.getByTestId('notification-detail-info-title'));
    expect(router.push).toHaveBeenLastCalledWith('/offers/22');
    expect(screen.queryByTestId('notification-detail-info-line-total')).toBeNull();
    // Le nom de l'autre partie ouvre sa page.
    await fireEvent.press(screen.getByTestId('notification-detail-menu-toggle'));
    await fireEvent.press(screen.getByTestId('notification-detail-menu-info'));
    jest.spyOn(offerService, 'member').mockResolvedValue({ title: 'Profil', name: 'Léa Membre', initials: 'LM', photo: null, since: '', description: null, facts: [], offers: null });
    await fireEvent.press(screen.getByTestId('notification-detail-info-line-member-value'));
    expect(await screen.findByTestId('member-sheet')).toBeTruthy();
  });

  it('le menu ⋮ servi par le serveur : un lien ouvre son écran, une entrée inconnue est ignorée ; sans entrée, pas de menu (décision 2026-11-27-menu-notification-serveur)', async () => {
    jest.spyOn(notificationService, 'conversation').mockResolvedValue({
      ...NOTIFICATION,
      menu: [
        { key: 'info', label: 'Détails', link: null },
        { key: 'partner', label: 'Voir le partenaire', link: '/partners/18' },
        { key: 'unknown', label: 'Inconnue', link: null },
      ],
    });
    await show();

    await fireEvent.press(await screen.findByTestId('notification-detail-menu-toggle'));
    expect(screen.queryByTestId('notification-detail-menu-unknown')).toBeNull();
    await fireEvent.press(screen.getByTestId('notification-detail-menu-partner'));
    expect(router.push).toHaveBeenLastCalledWith('/partners/18');
    // « Info » : titré du libellé servi.
    await fireEvent.press(screen.getByTestId('notification-detail-menu-toggle'));
    await fireEvent.press(screen.getByTestId('notification-detail-menu-info'));
    expect(screen.getByTestId('notification-detail-info-header')).toHaveTextContent('Détails');
  });

  it('les encadrés du haut sont fixés au-dessus des messages, hors du défilement ; ceux du bas sous la conversation (décision 2026-12-03-encadre-fixe-en-haut)', async () => {
    jest.spyOn(notificationService, 'conversation').mockResolvedValue({
      ...NOTIFICATION,
      boxes: [
        { position: 'top', tag: { label: 'En ligne', tone: 'success' }, title: '84 vues · 0 clic', text: 'Affiché jusqu’au 23 février 2027' },
        { title: 'Votre avis', text: 'Très bien.' },
      ],
    });
    await show();

    const scroll = await screen.findByTestId('notification-detail-scroll');
    const fixed = screen.getByTestId('notification-detail-fixed-top');
    expect(within(fixed).getByTestId('notification-detail-box-top-0-title')).toHaveTextContent('84 vues · 0 clic');
    expect(within(scroll).queryByTestId('notification-detail-boxes-top')).toBeNull();
    expect(within(scroll).getByTestId('notification-detail-box-0-title')).toHaveTextContent('Votre avis');
  });

  it('le statut servi, fixé en tête du contenu au-dessus des messages, pas dans la barre (décision 2026-12-03-statut-fixe-en-tete)', async () => {
    jest.spyOn(notificationService, 'conversation').mockResolvedValue({
      ...NOTIFICATION,
      heading: { title: 'Meubles Akwa', subtitle: null, link: '/partners/10', tag: { label: 'En ligne, expire dans 5 jours', tone: 'success' } },
    });
    await show();

    const fixed = await screen.findByTestId('notification-detail-fixed-top');
    expect(within(fixed).getByTestId('notification-detail-heading-tag')).toHaveTextContent('En ligne, expire dans 5 jours');
    // Centrée.
    expect(StyleSheet.flatten(screen.getByTestId('notification-detail-heading-tag-row').props.style)).toMatchObject({ justifyContent: 'center' });
    expect(within(screen.getByTestId('back-header')).queryByTestId('notification-detail-heading-tag')).toBeNull();
    expect(within(screen.getByTestId('notification-detail-scroll')).queryByTestId('notification-detail-heading-tag')).toBeNull();
  });

  it('l’encadré du haut flotte par-dessus la conversation, qui laisse sa hauteur au début (décision 2026-12-04-encadre-flottant)', async () => {
    jest.spyOn(notificationService, 'conversation').mockResolvedValue({ ...NOTIFICATION, boxes: [{ position: 'top', title: '', tag: { label: 'Acceptée', tone: 'success' }, attached: true, fit: true }] });
    await show();

    const fixed = await screen.findByTestId('notification-detail-fixed-top');
    expect(StyleSheet.flatten(fixed.props.style)).toMatchObject({ position: 'absolute', top: 0 });
    // Collé à la barre, un peu d’air au-dessus du statut (décision web 2026-12-09-statut-sans-fond).
    expect(StyleSheet.flatten(fixed.props.style).paddingTop).toBe(8);
    await act(async () => {
      fixed.props.onLayout({ nativeEvent: { layout: { x: 0, y: 0, width: 400, height: 30 } } });
    });
    expect(StyleSheet.flatten(screen.getByTestId('notification-detail-scroll').props.contentContainerStyle)).toMatchObject({ paddingTop: 54 });
  });

  it('sans encadré du haut : pas de zone fixe', async () => {
    await show();

    await screen.findByTestId('notification-detail-scroll');
    expect(screen.queryByTestId('notification-detail-fixed-top')).toBeNull();
  });

  it('sans menu servi : pas de bouton ⋮', async () => {
    jest.spyOn(notificationService, 'conversation').mockResolvedValue({ ...NOTIFICATION, menu: [] });
    await show();

    await screen.findByTestId('notification-detail-scroll');
    expect(screen.queryByTestId('notification-detail-menu-toggle')).toBeNull();
  });

  it('sans en-tête ni demande : dans « Info », le texte, sans le nom de qui agit, et ses liens', async () => {
    jest.spyOn(notificationService, 'conversation').mockResolvedValue({ ...NOTIFICATION, heading: null, booking: undefined });
    await show();
    // Sans en-tête, le titre de la notification dans la barre du haut.
    await waitFor(() => expect(screen.getByTestId('back-header-title')).toHaveTextContent('Demande de logement'));

    await fireEvent.press(screen.getByTestId('notification-detail-menu-toggle'));
    await fireEvent.press(screen.getByTestId('notification-detail-menu-info'));
    expect(screen.queryByTestId('notification-detail-info-title')).toBeNull();
    expect(screen.getByTestId('notification-detail-text')).toHaveTextContent('demande un séjour pour « Studio photos ».');
    expect(screen.getByTestId('notification-detail-text')).not.toHaveTextContent('Paul Etoa');
    await fireEvent.press(screen.getByText('Studio photos'));
    expect(router.push).toHaveBeenLastCalledWith('/offers/22');
    expect(screen.queryByTestId('notification-detail-text')).toBeNull();
  });

  it('un partenaire : « Dernières modifications » du menu ouvre ses lignes dans un panneau titré de l’entrée, pas dans « Info » (décision 2026-11-27-menu-dernieres-modifications)', async () => {
    jest.spyOn(notificationService, 'conversation').mockResolvedValue({
      ...NOTIFICATION,
      heading: { title: 'Déménagement Express', subtitle: 'En une journée.', link: '/partners/18' },
      booking: undefined,
      lines: [
        { key: 'changed_by', label: 'Modifié par', value: 'Awa', link: '/members/7', opens_in: 'sheet' },
        { key: 'slogan', label: 'Slogan', value: '« En une journée. » → « En une journée, sans casse. »' },
        { key: 'website', label: 'Lien', value: '(vide) → « https://demenagement.test »' },
      ],
      menu: [
        { key: 'info', label: 'Info', link: null },
        { key: 'lines', label: 'Dernières modifications', link: null },
      ],
    });
    await show();

    await fireEvent.press(await screen.findByTestId('notification-detail-menu-toggle'));
    await fireEvent.press(screen.getByTestId('notification-detail-menu-lines'));
    expect(screen.getByTestId('notification-detail-lines-header')).toHaveTextContent('Dernières modifications');
    expect(screen.getByTestId('notification-detail-lines-line-slogan-value')).toHaveTextContent('« En une journée. » → « En une journée, sans casse. »');
    expect(screen.getByTestId('notification-detail-lines-line-website-label')).toHaveTextContent('Lien\u00a0:');
    // Un lien ferme le panneau puis ouvre son écran.
    jest.spyOn(offerService, 'member').mockResolvedValue({ title: 'Profil', name: 'Admin', initials: 'AD', photo: null, since: '', description: null, facts: [], offers: null });
    await fireEvent.press(screen.getByTestId('notification-detail-lines-line-changed_by-value'));
    expect(await screen.findByTestId('member-sheet')).toBeTruthy();
    expect(screen.queryByTestId('notification-detail-lines-line-slogan')).toBeNull();

    // « Info » : l'en-tête, sans ces lignes.
    await fireEvent.press(screen.getByTestId('notification-detail-menu-toggle'));
    await fireEvent.press(screen.getByTestId('notification-detail-menu-info'));
    expect(screen.getByTestId('notification-detail-info-title')).toHaveTextContent('Déménagement Express');
    expect(screen.queryByTestId('notification-detail-info-line-slogan')).toBeNull();
  });

  it('un partenaire : « Info » ouvre sa fiche, la même que sa page, dans un panneau titré « Info » (décision 2026-11-27-info-partenaire-en-panneau)', async () => {
    jest.spyOn(notificationService, 'conversation').mockResolvedValue({
      ...NOTIFICATION,
      heading: { title: 'Déménagement Express', subtitle: null, link: '/partners/18' },
      booking: undefined,
      menu: [{ key: 'partner', label: 'Info', link: null, record: '18' }],
    });
    const get = jest.spyOn(partnerService, 'get').mockResolvedValue({
      id: '18', name: 'Déménagement Express', url: null, slogan: 'En une journée.', description: 'Camions et cartons.', website: null, cta_label: null, logo: null,
      contact_email: 'lea@example.test', contact_phone: null, status: { label: 'En ligne', tone: 'success' },
    });
    await show();

    await fireEvent.press(await screen.findByTestId('notification-detail-menu-toggle'));
    await fireEvent.press(screen.getByTestId('notification-detail-menu-partner'));
    expect(screen.getByTestId('notification-detail-partner-header')).toHaveTextContent('Info');
    expect(await screen.findByTestId('partner-name')).toHaveTextContent('Déménagement Express');
    expect(get).toHaveBeenCalledWith('18');
    expect(screen.getByTestId('partner-slogan')).toHaveTextContent('En une journée.');
    expect(screen.getByTestId('partner-email')).toBeTruthy();
    expect(screen.getByTestId('partner-description')).toHaveTextContent('Camions et cartons.');
    expect(screen.getByTestId('partner-status')).toHaveTextContent('En ligne');
    // Pas la fiche de la notification.
    expect(screen.queryByTestId('notification-detail-info')).toBeNull();
    await fireEvent.press(screen.getByTestId('notification-detail-partner-close'));
    expect(screen.queryByTestId('partner-name')).toBeNull();
  });

  it('un partenaire : « Membres » ouvre le nombre de ses comptes et chacun, l’administrateur en vert ; un membre ouvre son panneau : photo, nom, téléphone, e-mail (décisions 2026-11-27-partenaire-membres et 2026-11-27-partenaire-membre-panneau)', async () => {
    jest.spyOn(notificationService, 'conversation').mockResolvedValue({
      ...NOTIFICATION,
      heading: { title: 'Déménagement Express', subtitle: null, link: '/partners/18' },
      booking: undefined,
      menu: [
        { key: 'partner', label: 'Info', link: null, record: '18' },
        { key: 'members', label: 'Membres', link: null, record: '18' },
      ],
    });
    jest.spyOn(partnerService, 'get').mockResolvedValue({
      id: '18', name: 'Déménagement Express', url: null, slogan: 'En une journée.', description: null, website: null, cta_label: null, logo: null,
      members_label: '2 membres',
      members: [
        { id: '7', name: 'Awa', initials: 'A', photo: null, online: false, link: '/members/7', email: null, phone: null, is_admin: true, can_change_admin: false, can_remove: false, tag: { label: 'Administrateur', tone: 'success' } },
        { id: '9', name: 'Bruno', initials: 'B', photo: null, online: false, link: '/members/9', email: 'lea@example.test', phone: '+237 6 99 00 11 22', is_admin: false, can_change_admin: false, can_remove: false, tag: null },
      ],
    });
    await show();

    await fireEvent.press(await screen.findByTestId('notification-detail-menu-toggle'));
    await fireEvent.press(screen.getByTestId('notification-detail-menu-members'));
    expect(screen.getByTestId('notification-detail-members-header')).toHaveTextContent('Membres');
    expect(await screen.findByTestId('partner-members-count')).toHaveTextContent('2 membres');
    // Ni le nom ni le slogan du partenaire.
    expect(screen.queryByText('En une journée.')).toBeNull();
    expect(screen.getByTestId('partner-member-7-name')).toHaveTextContent('Awa');
    expect(screen.getByTestId('partner-member-7-tag')).toHaveTextContent('Administrateur');
    expect(StyleSheet.flatten(screen.getByTestId('partner-member-7-tag').props.style)).toMatchObject({ backgroundColor: '#2E9D5B' });
    expect(screen.queryByTestId('partner-member-9-tag')).toBeNull();

    // Un membre : son panneau, le formulaire servi `partner.member` (décision 2026-12-05-membre-formulaire-servi) ; pas de
    // page ouverte.
    mockMemberForm = memberForm('Bruno');
    await fireEvent.press(screen.getByTestId('partner-member-9'));
    expect(router.push).not.toHaveBeenCalled();
    expect(mockUseFormDefinition).toHaveBeenCalledWith('partner.member', '18.9');
    expect(screen.getByTestId('partner-member-sheet-header')).toHaveTextContent('Bruno');
    await fireEvent.press(screen.getByTestId('partner-member-sheet-close'));
    await waitFor(() => expect(screen.queryByTestId('partner-member-sheet')).toBeNull());
  });

  it('le panneau d’un membre est servi : envoyé (un membre retiré), il se ferme, dit le message et relit le partenaire (décision 2026-12-05-membre-formulaire-servi)', async () => {
    jest.spyOn(notificationService, 'conversation').mockResolvedValue({ ...NOTIFICATION, menu: [{ key: 'members', label: 'Membres', link: null, record: '18' }] });
    const awa = { id: '7', name: 'Awa', initials: 'A', photo: null, online: true, link: '/members/7', email: null, phone: null, is_admin: true, can_change_admin: false, can_remove: false, tag: { label: 'Administrateur', tone: 'success' } };
    const bruno = { id: '9', name: 'Bruno', initials: 'B', photo: null, online: false, link: '/members/9', email: null, phone: null, is_admin: false, can_change_admin: true, can_remove: true, tag: null };
    const base = { id: '18', name: 'Déménagement Express', url: null, description: null, website: null, cta_label: null, logo: null };
    const get = jest.spyOn(partnerService, 'get')
      .mockResolvedValueOnce({ ...base, members_label: '2 membres', members: [awa, bruno] })
      .mockResolvedValue({ ...base, members_label: '1 membre', members: [awa] });
    mockMemberForm = memberForm('Bruno');
    await show();

    await fireEvent.press(await screen.findByTestId('notification-detail-menu-toggle'));
    await fireEvent.press(screen.getByTestId('notification-detail-menu-members'));
    await fireEvent.press(await screen.findByTestId('partner-member-9'));
    // Le formulaire (simulé ici) a fini : le panneau se ferme, le message, le partenaire relu.
    await act(async () => fireEvent.press(screen.getByTestId('profile-form')));
    await waitFor(() => expect(screen.queryByTestId('partner-member-sheet')).toBeNull());
    expect(currentToast()?.message).toBe('Demande modifiée.');
    await waitFor(() => expect(screen.queryByTestId('partner-member-9')).toBeNull());
    expect(get.mock.calls.length).toBeGreaterThanOrEqual(2);
  });

  it('« Membres » sans compte : le panneau dit « Aucun membre » (décision 2026-11-27-menu-entrees-vides)', async () => {
    jest.spyOn(notificationService, 'conversation').mockResolvedValue({ ...NOTIFICATION, menu: [{ key: 'members', label: 'Membres', link: null, record: '18' }] });
    jest.spyOn(partnerService, 'get').mockResolvedValue({ id: '18', name: 'Déménagement Express', url: null, description: null, website: null, cta_label: null, logo: null, members_label: 'Aucun membre', members: [] });
    await show();

    await fireEvent.press(await screen.findByTestId('notification-detail-menu-toggle'));
    await fireEvent.press(screen.getByTestId('notification-detail-menu-members'));
    expect(await screen.findByTestId('partner-members-count')).toHaveTextContent('Aucun membre');
  });

  it('« Dernières modifications » sans lignes : montrée quand même, son panneau dit le texte vide servi (décision 2026-11-27-menu-entrees-vides)', async () => {
    jest.spyOn(notificationService, 'conversation').mockResolvedValue({
      ...NOTIFICATION,
      lines: null,
      menu: [
        { key: 'info', label: 'Info', link: null },
        { key: 'lines', label: 'Dernières modifications', link: null, empty: 'Aucune modification enregistrée.' },
      ],
    });
    await show();

    await fireEvent.press(await screen.findByTestId('notification-detail-menu-toggle'));
    await fireEvent.press(screen.getByTestId('notification-detail-menu-lines'));
    expect(screen.getByTestId('notification-detail-lines-header')).toHaveTextContent('Dernières modifications');
    expect(screen.getByTestId('notification-detail-lines-empty')).toHaveTextContent('Aucune modification enregistrée.');
  });

  it('un en-tête sans lien ni sous-titre, sans demande : le titre seul, pas de texte ni de lignes (décision 2026-11-26-booking-summary)', async () => {
    jest.spyOn(notificationService, 'conversation').mockResolvedValue({ ...NOTIFICATION, heading: { title: 'Agence du port', subtitle: null, link: null }, booking: undefined });
    await show();

    await fireEvent.press(await screen.findByTestId('notification-detail-menu-toggle'));
    await fireEvent.press(screen.getByTestId('notification-detail-menu-info'));
    expect(screen.getByTestId('notification-detail-info-title')).toHaveTextContent('Agence du port');
    expect(screen.getByTestId('notification-detail-info-title').props.accessibilityRole).toBeUndefined();
    expect(screen.queryByTestId('notification-detail-info-subtitle')).toBeNull();
    expect(screen.queryByTestId('notification-detail-text')).toBeNull();
    expect(screen.queryByTestId('notification-detail-info-line-member')).toBeNull();
  });

  it('un en-tête et le texte demandé par le serveur : le texte sous le titre (décision 2026-12-04-info-texte-abonnement)', async () => {
    jest.spyOn(notificationService, 'conversation').mockResolvedValue({
      ...NOTIFICATION,
      heading: { title: 'Studio meublé à Akwa', subtitle: null, link: '/offers/3' },
      booking: undefined,
      body: 'Abonnement : 3 mois · 13 500 FCFA\n\nPayez par Orange Money ou MTN MoMo.',
      summary: null,
      info_text: true,
    });
    await show();

    await fireEvent.press(await screen.findByTestId('notification-detail-menu-toggle'));
    await fireEvent.press(screen.getByTestId('notification-detail-menu-info'));
    expect(screen.getByTestId('notification-detail-info-title')).toHaveTextContent('Studio meublé à Akwa');
    expect(screen.getByTestId('notification-detail-text')).toHaveTextContent(/Abonnement\s:\s3 mois · 13\s500 FCFA/);
    expect(screen.getByTestId('notification-detail-text')).toHaveTextContent(/Payez par Orange Money ou MTN MoMo\.$/);
  });

  it('sans demande, les lignes servies pour « Info » (décision 2026-12-04-info-lignes-message)', async () => {
    jest.spyOn(notificationService, 'conversation').mockResolvedValue({
      ...NOTIFICATION,
      heading: { title: 'Studio meublé à Akwa', subtitle: 'Location meublée · Studio · Douala', link: '/offers/3' },
      booking: undefined,
      info_lines: [
        { key: 'price', label: 'Loyer', value: '60 000 FCFA / jour' },
        { key: 'address', label: 'Adresse', value: 'Rue Njo-Njo 12, Douala' },
      ],
    });
    await show();

    await fireEvent.press(await screen.findByTestId('notification-detail-menu-toggle'));
    await fireEvent.press(screen.getByTestId('notification-detail-menu-info'));
    expect(screen.getByTestId('notification-detail-info-line-price-value')).toHaveTextContent('60 000 FCFA / jour');
    expect(screen.getByTestId('notification-detail-info-line-address-value')).toHaveTextContent('Rue Njo-Njo 12, Douala');
  });

  it('les lignes servies avant le texte (décision 2026-12-04-info-reference-abonnement)', async () => {
    jest.spyOn(notificationService, 'conversation').mockResolvedValue({
      ...NOTIFICATION,
      heading: { title: 'Studio meublé à Akwa', subtitle: null, link: '/offers/3' },
      booking: undefined,
      body: 'Payez par Orange Money.',
      summary: null,
      info_text: true,
      info_lines: [{ key: 'reference', label: 'Référence', value: 'STAY-2RKZHE' }],
    });
    await show();

    await fireEvent.press(await screen.findByTestId('notification-detail-menu-toggle'));
    await fireEvent.press(screen.getByTestId('notification-detail-menu-info'));
    const json = JSON.stringify(screen.toJSON());
    expect(json.indexOf('notification-detail-info-line-reference')).toBeLessThan(json.indexOf('"notification-detail-text"'));
  });

  it('le bouton du bas ouvre son écran', async () => {
    await show();

    await fireEvent.press(await screen.findByTestId('notification-detail-open-button'));
    expect(screen.getByTestId('notification-detail-open-button')).toHaveTextContent('Traiter la demande');
    expect(screen.queryByTestId('notification-detail-open-secondary')).toBeNull();
    expect(router.push).toHaveBeenLastCalledWith({ pathname: '/lists/[list]', params: { list: 'offer.bookings.received' } });
  });

  it('dans le fil d’un partenaire, un membre touché ouvre son panneau de membre servi (décision web 2026-12-14-fil-partenaire-panneau-membre)', async () => {
    jest.spyOn(notificationService, 'conversation').mockResolvedValue({
      ...NOTIFICATION,
      history: [
        { id: 's1', label: 'Message', actor: { id: '9', name: 'Awa Ngono', initials: '', photo: null, online: false, link: '/forms/partner.member.card?record=18.9', opens_in: 'sheet' }, message: 'Bonjour !', created_at: '2026-11-20T09:00:00Z', stamp: '20 nov. 2026 09:00' },
      ],
    });
    await show();

    await fireEvent.press(await screen.findByTestId('notification-history-0-actor'));
    expect(router.push).not.toHaveBeenCalled();
    expect(screen.queryByTestId('member-sheet')).toBeNull();
    expect(screen.getByTestId('profile-form')).toHaveTextContent('partner.member.card:18.9');
  });

  it('le membre, demande en attente : « Modifier » et « Annuler » ouvrent leur formulaire dans un panneau ; envoyé, il se ferme et la demande est relue (décision 2026-11-26-formulaires-en-panneau)', async () => {
    jest.spyOn(notificationService, 'conversation').mockResolvedValue({
      ...NOTIFICATION,
      link: '/forms/offer.booking.edit?record=9',
      link_opens_in: 'sheet',
      link_label: 'Modifier',
      secondary_link: '/forms/offer.booking.cancel?record=9',
      secondary_link_opens_in: 'sheet',
      secondary_link_label: 'Annuler',
    });
    await show();

    expect(await screen.findByTestId('notification-detail-open-button')).toHaveTextContent('Modifier');
    await fireEvent.press(screen.getByTestId('notification-detail-open-button'));
    // Le panneau, pas un écran : titré par le formulaire, le formulaire et son enregistrement dedans.
    expect(router.push).not.toHaveBeenCalled();
    expect(screen.getByTestId('notification-detail-form-header')).toHaveTextContent('Modifier la demande de séjour');
    expect(screen.getByTestId('profile-form')).toHaveTextContent('offer.booking.edit:9');

    // Envoyé : le panneau se ferme, le message s'affiche, la demande est relue.
    await act(async () => fireEvent.press(screen.getByTestId('profile-form')));
    expect(screen.queryByTestId('notification-detail-form')).toBeNull();
    expect(currentToast()?.message).toBe('Demande modifiée.');
    expect(notificationService.conversation).toHaveBeenCalledTimes(2);

    // « Annuler », à gauche (décision 2026-11-21-annuler-depuis-le-detail) : son formulaire ; la croix le ferme sans envoyer.
    expect(screen.getByTestId('notification-detail-open-secondary')).toHaveTextContent('Annuler');
    await fireEvent.press(screen.getByTestId('notification-detail-open-secondary'));
    expect(screen.getByTestId('profile-form')).toHaveTextContent('offer.booking.cancel:9');
    await fireEvent.press(screen.getByTestId('notification-detail-form-close'));
    expect(screen.queryByTestId('notification-detail-form')).toBeNull();
    expect(notificationService.conversation).toHaveBeenCalledTimes(2);
  });

  it('un bouton vers un autre écran que le profil (« Laisser un avis ») l’ouvre ; au retour, la demande est relue (décision 2026-11-21-detail-reservation-modifier)', async () => {
    jest.spyOn(notificationService, 'conversation').mockResolvedValue({ ...NOTIFICATION, link: '/offers/5/review', link_label: 'Laisser un avis' });
    await show();

    await fireEvent.press(await screen.findByTestId('notification-detail-open-button'));
    expect(router.push).toHaveBeenLastCalledWith('/offers/5/review');
    expect(screen.queryByTestId('notification-detail-form')).toBeNull();

    // La première mise au premier plan ne relit rien ; la suivante (retour de l'écran), si.
    const focus = useFocusEffect.mock.calls.at(-1)?.[0] as () => void;
    focus();
    expect(notificationService.conversation).toHaveBeenCalledTimes(1);
    await act(async () => focus());
    expect(notificationService.conversation).toHaveBeenCalledTimes(2);
  });
});

/** Le formulaire servi d'un membre (décision 2026-12-05-membre-formulaire-servi) : son nom en titre, à la hauteur de son contenu. */
function memberForm(name: string): unknown {
  return { name: 'partner.member', title: name, subtitle: null, fit_content: true, avatar: { name, initials: 'B', photo: null, online: false }, fields: [], after_submit: [], submit: { label: '', hidden: true } };
}
