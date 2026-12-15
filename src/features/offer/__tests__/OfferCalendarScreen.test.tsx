import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import { router } from 'expo-router';
import { Alert, StyleSheet } from 'react-native';

import { profileFormService } from '@/features/auth/services/ProfileFormService';
import { ApiError } from '@/shared/api/errors';
import { TEST_I18N } from '@/shared/i18n/test-messages';
import { I18nContext } from '@/shared/i18n/I18nContext';
import { TONE_COLORS } from '@/shared/components/StatusTag';
import { ToastHost } from '@/shared/components/Toast';

import { OfferCalendarScreen } from '../screens/OfferCalendarScreen';
import { offerService } from '../services/OfferService';
import type { OfferCalendarMonth } from '../types';

jest.mock('@/shared/config', () => ({ API_URL: 'http://api.test' }));
jest.mock('expo-symbols', () => ({ SymbolView: () => null }));
jest.mock('expo-router', () => ({ router: { back: jest.fn(), push: jest.fn(), canGoBack: () => true }, useFocusEffect: jest.fn(), useRootNavigationState: () => undefined, useNavigationContainerRef: () => ({ getRootState: () => undefined, dispatch: jest.fn() }) }));
jest.mock('@/features/form/hooks/useFormDefinition', () => ({ useFormDefinition: () => ({ data: { title: 'Accepter la demande', fit_content: true } }) }));
jest.mock('@/features/auth/screens/ProfileFormScreen', () => {
  const { Pressable, Text } = jest.requireActual<typeof import('react-native')>('react-native');

  return {
    profileContentStyle: {},
    formTitle: (definition?: { title?: string }) => definition?.title ?? '',
    ProfileForm: ({ form, record, onDone }: { form: string; record?: string; onDone: (success: { action: string; message: string }) => void }) => (
      <Pressable testID="profile-form" onPress={() => onDone({ action: 'back', message: 'Demande acceptée.' })}>
        <Text>{`${form}:${record}`}</Text>
      </Pressable>
    ),
  };
});
jest.mock('react-native-safe-area-context', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');

  return { SafeAreaView: View, SafeAreaProvider: View, useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }) };
});

/** Le fond du jour montré : `backgroundSelected` du thème clair. */
const SELECTED = '#E0E1E6';

const DECEMBER: OfferCalendarMonth = {
  // Le titre de l'offre dans la barre du haut, à gauche (décision 2026-12-02-calendrier-offre-titre).
  title: 'Studio photos',
  title_align: 'left',
  subtitle: 'Location meublée · Studio',
  heading: null,
  composed_title: 'Location meublée · Studio · Douala',
  address: 'Rue Njo-Njo, Bonapriso, 00237 Douala, Cameroun',
  indication: 'Portail vert, 2e étage.',
  month: '2026-12',
  label: 'Décembre 2026',
  previous: '2026-11',
  next: '2027-01',
  weekdays: ['Lu', 'Ma', 'Me', 'Je', 'Ve', 'Sa', 'Di'],
  offset: 1,
  days: [
    { date: '2026-12-01', day: 1, state: 'accepted', dot: null },
    { date: '2026-12-02', day: 2, state: 'conflict', dot: null },
    { date: '2026-12-03', day: 3, state: 'free', dot: 'warning' },
    { date: '2026-12-05', day: 5, state: 'free', dot: null },
  ],
  legend: [{ kind: 'day', tone: 'accepted', label: 'Acceptée' }],
};

const BLOCK = {
  label: 'Bloquer ce jour',
  style: 'destructive',
  confirm: 'Bloquer ce jour ?',
  submission: { method: 'PUT', endpoint: '/v1/offers/7/blocked-dates/2026-12-03', destructive: false, success: { action: 'back', message: 'Jour rendu indisponible.' } },
  form: null,
};

async function show() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  await render(
    <QueryClientProvider client={client}>
      <I18nContext.Provider value={TEST_I18N}>
        <OfferCalendarScreen id="7" />
        {/* Le bandeau des messages, celui de la racine de l'app : plus de panneau qui porte le sien. */}
        <ToastHost />
      </I18nContext.Provider>
    </QueryClientProvider>,
  );
}

describe('OfferCalendarScreen (décision 2026-11-19-contrat-calendrier-offre)', () => {
  beforeEach(() => {
    // Aujourd'hui, le 5 décembre 2026 : seule la date est figée, les minuteries restent vraies.
    jest.useFakeTimers({
      now: new Date(2026, 11, 5, 10, 0, 0),
      doNotFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'setImmediate', 'clearImmediate', 'nextTick', 'queueMicrotask', 'performance', 'requestAnimationFrame', 'cancelAnimationFrame', 'hrtime', 'requestIdleCallback', 'cancelIdleCallback'],
    });
    jest.spyOn(offerService, 'calendar').mockResolvedValue(DECEMBER);
    jest.spyOn(offerService, 'calendarDay').mockResolvedValue({
      title: 'Jeudi 3 décembre 2026',
      items: [
        {
          id: '9',
          title: 'Marie Curie',
          subtitle: 'Séjour · du 3 déc. 2026 au 6 déc. 2026',
          image: null,
          rating: null,
          highlight: null,
          date: '2026-11-19T10:00:00Z',
          date_text: '19 nov. 2026 11:00',
          tag: { label: 'En attente', tone: 'warning' },
          link: '/notifications/0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d',
          edit: null,
          delete: null,
          actions: [
            { label: 'Accepter', style: 'primary', confirm: null, submission: null, form: { form: 'offer.booking.accept', record: '9' }, link: null },
            { label: 'Refuser', style: 'destructive', confirm: null, submission: null, form: { form: 'offer.booking.refuse', record: '9' }, link: null },
          ],
        },
      ],
      empty: 'Aucune demande ce jour-là.',
      action: BLOCK,
      note: null,
    });
  });
  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it('le mois en grille, ses couleurs, ses points et sa légende ; les flèches changent de mois', async () => {
    await show();

    expect(await screen.findByText('Décembre 2026')).toBeTruthy();
    expect(screen.getByTestId('back-header-title')).toHaveTextContent('Studio photos');
    expect(StyleSheet.flatten(screen.getByTestId('back-header-title').props.style)).toMatchObject({ textAlign: 'left' });
    // Dessous, le titre composé servi, aligné comme lui (décision 2026-12-08-calendrier-titre-compose-dans-la-barre).
    expect(screen.getByTestId('back-header-subtitle')).toHaveTextContent('Location meublée · Studio');
    expect(screen.queryByTestId('offer-calendar-heading')).toBeNull();
    // À la taille du texte, en gras (décision 2026-11-22-calendrier-titre-taille-texte).
    const size = (id: string) => (StyleSheet.flatten(screen.getByTestId(id).props.style) as { fontSize?: number }).fontSize;
    // Dessous, le titre composé et l'adresse en petit, comme sur la page d'une demande (décision
    // 2026-11-22-calendrier-textes-comme-detail).
    expect(size('offer-calendar-composed-title')).toBe(14);
    expect(size('offer-calendar-address')).toBe(14);
    expect(screen.getByTestId('offer-calendar-composed-title')).toHaveTextContent('Location meublée · Studio · Douala');
    expect(screen.getByTestId('offer-calendar-address')).toHaveTextContent('Rue Njo-Njo, Bonapriso, 00237 Douala, Cameroun');
    expect(screen.getByTestId('offer-calendar-indication')).toHaveTextContent('Portail vert, 2e étage.');
    expect(offerService.calendar).toHaveBeenCalledWith('7', null);
    expect(StyleSheet.flatten(screen.getByTestId('offer-calendar-day-2026-12-01').props.style)).toMatchObject({ backgroundColor: '#2E9D5B' });
    expect(StyleSheet.flatten(screen.getByTestId('offer-calendar-day-2026-12-02').props.style)).toMatchObject({ backgroundColor: TONE_COLORS.danger });
    expect(screen.getByTestId('offer-calendar-dot-2026-12-03')).toBeTruthy();
    expect(screen.getByText('Acceptée')).toBeTruthy();
    // Le jour montré d'abord : aujourd'hui, dans le mois courant (décision 2026-12-02-calendrier-jour-selectionne).
    await waitFor(() => expect(offerService.calendarDay).toHaveBeenCalledWith('7', '2026-12-05'));

    await fireEvent.press(screen.getByTestId('offer-calendar-next'));
    await waitFor(() => expect(offerService.calendar).toHaveBeenLastCalledWith('7', '2027-01'));
  });

  it('toucher un jour le montre sous la grille, encadré : ses demandes, et « Bloquer ce jour » après confirmation (décision 2026-12-02-calendrier-jour-selectionne)', async () => {
    const submit = jest.spyOn(profileFormService, 'submit').mockResolvedValue({ kind: 'none' });
    jest.spyOn(Alert, 'alert').mockImplementation((_title, _message, buttons) => buttons?.[1]?.onPress?.());
    await show();

    await fireEvent.press(await screen.findByTestId('offer-calendar-day-2026-12-03'));
    expect(await screen.findByText('Jeudi 3 décembre 2026')).toBeTruthy();
    expect(offerService.calendarDay).toHaveBeenCalledWith('7', '2026-12-03');
    // La carte de « Demandes reçues » (décision 2026-11-22-calendrier-carte-demandes-recues) : le nom du membre, le
    // statut, le type et les dates, la date.
    // Le nom du membre sans lien (décision 2026-11-22-calendrier-membre-sans-lien).
    expect(screen.getByTestId('calendar-title-9')).toHaveTextContent('Marie Curie');
    expect(screen.queryByTestId('calendar-title-link-9')).toBeNull();
    expect(screen.getByText('En attente')).toBeTruthy();
    expect(screen.getByText('Séjour · du 3 déc. 2026 au 6 déc. 2026')).toBeTruthy();
    expect(screen.getByTestId('calendar-date-9')).toBeTruthy();
    // Deux par ligne, à parts égales, le premier à droite (décisions 2026-11-22-calendrier-deux-boutons-par-ligne et
    // 2026-11-22-calendrier-premier-bouton-a-droite).
    expect(StyleSheet.flatten(screen.getByTestId('calendar-action-9-buttons').props.style)).toMatchObject({ flexDirection: 'row-reverse', flexWrap: 'wrap' });
    expect(StyleSheet.flatten(screen.getByTestId('calendar-action-9-primary').props.style)).toMatchObject({ flexGrow: 1, flexBasis: '40%' });
    expect(StyleSheet.flatten(screen.getByTestId('calendar-action-9-buttons').props.style)).toMatchObject({ marginTop: 16 });
    expect(screen.getByTestId('calendar-action-9-primary')).toBeTruthy();
    // Sous la date, la carte en colonne (décision 2026-11-22-calendrier-boutons-sous-la-date).
    expect(StyleSheet.flatten(screen.getByTestId('calendar-row-9').props.style)).toMatchObject({ flexDirection: 'column' });
    const json = JSON.stringify(screen.toJSON());
    expect(json.indexOf('"testID":"calendar-date-9"')).toBeLessThan(json.indexOf('"testID":"calendar-action-9-buttons"'));
    expect(screen.getByTestId('calendar-action-9-destructive')).toBeTruthy();
    // Sous la grille fixe, dans ce qui défile : la légende, le jour, puis « Bloquer » après les demandes (décisions
    // 2026-12-02-calendrier-jour-selectionne et 2026-12-02-calendrier-sans-erreur).
    expect(screen.getByTestId('offer-calendar-scroll')).toContainElement(screen.getByText('Bloquer ce jour'));
    expect(screen.getByTestId('offer-calendar-fixed')).toContainElement(screen.getByTestId('offer-calendar'));
    expect(screen.getByTestId('offer-calendar-scroll')).not.toContainElement(screen.getByTestId('offer-calendar'));
    expect(json.indexOf('"testID":"offer-calendar-legend"')).toBeLessThan(json.indexOf('"testID":"offer-calendar-day-title"'));
    expect(json.indexOf('"testID":"calendar-action-9-buttons"')).toBeLessThan(json.indexOf('"testID":"offer-calendar-day-action'));
    // Le jour montré en gris clair (décision 2026-12-02-jour-choisi-gris), la couleur de son état en trait dessous ;
    // aujourd'hui, un point.
    expect(StyleSheet.flatten(screen.getByTestId('offer-calendar-day-2026-12-03').props.style)).toMatchObject({ backgroundColor: SELECTED });
    expect(screen.queryByTestId('offer-calendar-bar-2026-12-03')).toBeNull();
    expect(screen.getByTestId('offer-calendar-today-2026-12-05')).toBeTruthy();
    expect(StyleSheet.flatten(within(screen.getByTestId('offer-calendar-day-2026-12-05')).getByText('5').props.style)).toMatchObject({ fontWeight: 700 });
    await fireEvent.press(screen.getByTestId('offer-calendar-day-2026-12-02'));
    expect(StyleSheet.flatten(screen.getByTestId('offer-calendar-bar-2026-12-02').props.style)).toMatchObject({ backgroundColor: TONE_COLORS.danger });
    await fireEvent.press(screen.getByTestId('offer-calendar-day-2026-12-03'));
    expect(await screen.findByText('Bloquer ce jour')).toBeTruthy();

    await fireEvent.press(screen.getByText('Bloquer ce jour'));
    await waitFor(() => expect(submit).toHaveBeenCalledWith(expect.objectContaining({ method: 'PUT', endpoint: '/v1/offers/7/blocked-dates/2026-12-03' }), {}));
    expect(await screen.findByText('Jour rendu indisponible.')).toBeTruthy();
  });

  it('les demandes du jour en lignes d’agenda : le nom, les dates, le statut ; la ligne ouvre la demande (décision 2026-12-02-calendrier-lignes-agenda)', async () => {
    jest.spyOn(offerService, 'calendarDay').mockResolvedValue({
      title: 'Jeudi 3 décembre 2026',
      items: [],
      entries: [{ id: '9', title: 'Paul Etoa', subtitle: 'Séjour · du 3 déc. 2026 au 6 déc. 2026', status: { label: 'En attente', tone: 'warning' }, link: '/notifications/0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d' }],
      empty: 'Aucune demande ce jour-là.',
      action: null,
      note: null,
    });
    await show();

    const entry = within(await screen.findByTestId('offer-calendar-entry-9'));
    expect(entry.getByText('Paul Etoa')).toBeTruthy();
    expect(entry.getByText('Séjour · du 3 déc. 2026 au 6 déc. 2026')).toBeTruthy();
    expect(StyleSheet.flatten(entry.getByText('En attente').props.style)).toMatchObject({ color: TONE_COLORS.warning });
    expect(StyleSheet.flatten(screen.getByTestId('offer-calendar-entry-9-bar').props.style)).toMatchObject({ backgroundColor: TONE_COLORS.warning });
    // Ni carte, ni boutons, ni date de message.
    expect(screen.queryByTestId('calendar-row-9')).toBeNull();
    expect(screen.queryByText('Accepter')).toBeNull();
    await fireEvent.press(screen.getByTestId('offer-calendar-entry-9'));
    expect(router.push).toHaveBeenCalledWith('/notifications/0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d');
  });

  it('le statut servi à droite, sur la ligne du nom ; les dates dessous, sur toute la largeur (décision 2026-12-08-statut-flottant)', async () => {
    const day = await offerService.calendarDay('7', '2026-12-03');
    jest.spyOn(offerService, 'calendarDay').mockResolvedValue({ ...day, items: day.items.map((item) => ({ ...item, tag: { label: 'En attente', tone: 'warning', position: 'right' } })) });
    await show();

    await fireEvent.press(await screen.findByTestId('offer-calendar-day-2026-12-03'));
    const row = await screen.findByTestId('calendar-tag-right-row-9');
    expect(StyleSheet.flatten(row.props.style)).toMatchObject({ flexDirection: 'row', alignItems: 'center' });
    expect(row).toContainElement(screen.getByTestId('calendar-tag-9'));
    expect(row).toContainElement(screen.getByTestId('calendar-title-9'));
    expect(row).not.toContainElement(screen.getByTestId('calendar-subtitle-9'));
    expect(screen.queryByTestId('calendar-tags-9')).toBeNull();
  });

  it('un bouton servi en panneau ouvre son formulaire par-dessus le calendrier (décision 2026-12-07-calendrier-boutons-en-panneau)', async () => {
    const day = await offerService.calendarDay('7', '2026-12-03');
    jest.spyOn(offerService, 'calendarDay').mockResolvedValue({ ...day, items: day.items.map((item) => ({ ...item, actions: (item.actions ?? []).map((action) => ({ ...action, opens_in: 'sheet' })) })) });
    await show();

    await fireEvent.press(await screen.findByTestId('offer-calendar-day-2026-12-03'));
    await fireEvent.press(await screen.findByTestId('calendar-action-9-primary'));
    expect(router.push).not.toHaveBeenCalledWith(expect.objectContaining({ pathname: '/profile/[form]' }));
    expect(await screen.findByTestId('profile-form')).toHaveTextContent('offer.booking.accept:9');
    // Envoyé : le panneau se ferme.
    await fireEvent.press(screen.getByTestId('profile-form'));
    expect(screen.queryByTestId('profile-form')).toBeNull();
  });

  it('le refus du serveur s’affiche', async () => {
    jest.spyOn(profileFormService, 'submit').mockRejectedValue(new ApiError(422, 'Invalid', { date: ['Un séjour accepté occupe ce jour.'] }));
    jest.spyOn(Alert, 'alert').mockImplementation((_title, _message, buttons) => buttons?.[1]?.onPress?.());
    await show();

    await fireEvent.press(await screen.findByTestId('offer-calendar-day-2026-12-03'));
    await fireEvent.press(await screen.findByText('Bloquer ce jour'));

    expect(await screen.findByText('Un séjour accepté occupe ce jour.')).toBeTruthy();
  });

  it('à l’ouverture, le jour montré est aujourd’hui dans le mois courant, sinon le 1er du mois (décision 2026-12-02-calendrier-jour-selectionne)', async () => {
    jest.spyOn(offerService, 'calendar').mockResolvedValue({ ...DECEMBER, month: '2030-05', days: [{ date: '2030-05-01', day: 1, state: 'free', dot: null }] });
    await show();

    await waitFor(() => expect(offerService.calendarDay).toHaveBeenCalledWith('7', '2030-05-01'));
    expect(await screen.findByTestId('offer-calendar-day-title')).toHaveTextContent('Jeudi 3 décembre 2026');
    expect(StyleSheet.flatten(screen.getByTestId('offer-calendar-day-2030-05-01').props.style)).toMatchObject({ backgroundColor: SELECTED });
  });

  it('s’ouvre sur le jour demandé, son mois ouvert (décision 2026-12-02-calendrier-offres-du-jour)', async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    await render(
      <QueryClientProvider client={client}>
        <I18nContext.Provider value={TEST_I18N}>
          <OfferCalendarScreen id="7" day="2026-12-03" />
        </I18nContext.Provider>
      </QueryClientProvider>,
    );

    await waitFor(() => expect(offerService.calendar).toHaveBeenCalledWith('7', '2026-12'));
    await waitFor(() => expect(offerService.calendarDay).toHaveBeenCalledWith('7', '2026-12-03'));
    expect(offerService.calendarDay).not.toHaveBeenCalledWith('7', '2026-12-05');
  });

  it('s’ouvre sur le mois demandé (« Traiter la demande » d’une notification)', async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    await render(
      <QueryClientProvider client={client}>
        <I18nContext.Provider value={TEST_I18N}>
          <OfferCalendarScreen id="7" month="2026-12" />
        </I18nContext.Provider>
      </QueryClientProvider>,
    );

    await waitFor(() => expect(offerService.calendar).toHaveBeenCalledWith('7', '2026-12'));
  });

  it('à une adresse servie, dans un onglet : toutes ses offres, sans barre du haut (décision 2026-12-02-calendrier-mes-offres)', async () => {
    jest.spyOn(offerService, 'calendarAt').mockResolvedValue({
      ...DECEMBER,
      // Plusieurs points sous un jour (décision 2026-12-02-calendrier-quatre-points).
      days: [...DECEMBER.days, { date: '2026-12-07', day: 7, state: 'free', dot: 'danger', dots: ['danger', 'success'] }, { date: '2026-12-26', day: 26, state: 'free', dot: 'blocked', dots: ['blocked'] }],
      // Sans titre (décision 2026-12-02-calendrier-sans-titre).
      heading: null,
      composed_title: null,
      address: null,
      indication: null,
    });
    const card = (id: string, title: string) => ({ id, title, subtitle: 'Visite · le 3 déc. 2026', image: null, rating: null, highlight: null, tag: { label: 'En attente', tone: 'warning' }, link: null, edit: null, delete: null, actions: [] });
    jest.spyOn(offerService, 'calendarDayAt').mockImplementation(async (_endpoint, date) =>
      date === '2026-12-03'
        ? {
            title: 'Jeudi 3 décembre 2026',
            items: [card('9', 'Awa'), card('10', 'Paul')],
            // Une ligne par offre, à la place des demandes (décision 2026-12-02-calendrier-offres-du-jour).
            offers: [
              { id: '4', title: 'Maison Bonapriso', subtitle: 'Location · Maison · Douala', image: null, link: '/offers/4/calendar?day=2026-12-03', tags: [{ label: 'En conflit', tone: 'danger' }, { label: '2 en attente', tone: 'warning' }] },
              { id: '5', title: 'Studio photos', subtitle: null, image: null, link: '/offers/5/calendar?day=2026-12-03', tags: [{ label: '1 acceptée', tone: 'success' }] },
            ],
            empty: 'Aucune demande ce jour-là.',
            action: null,
            note: null,
          }
        : date === '2026-12-26'
          ? {
              // Seulement bloqué : aucune demande, mais la ligne de l'offre.
              title: 'Samedi 26 décembre 2026',
              items: [],
              offers: [{ id: '5', title: 'Studio photos', subtitle: null, image: null, link: '/offers/5/calendar?day=2026-12-26', tags: [{ label: 'Indisponible', tone: 'blocked' }] }],
              empty: 'Aucune demande ce jour-là.',
              action: null,
              note: null,
            }
          : { title: 'Samedi 5 décembre 2026', items: [], offers: [], empty: 'Aucune demande ce jour-là.', action: null, note: null },
    );
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    await render(
      <QueryClientProvider client={client}>
        <I18nContext.Provider value={TEST_I18N}>
          <OfferCalendarScreen endpoint="/v1/my-offers/calendar" embedded />
        </I18nContext.Provider>
      </QueryClientProvider>,
    );

    expect(await screen.findByTestId('offer-calendar-dots-2026-12-07')).toBeTruthy();
    expect(screen.queryByTestId('offer-calendar-heading')).toBeNull();
    expect(offerService.calendarAt).toHaveBeenCalledWith('/v1/my-offers/calendar', null);
    expect(offerService.calendar).not.toHaveBeenCalled();
    expect(screen.queryByTestId('back-header')).toBeNull();
    expect(screen.getByTestId('offer-calendar-dots-2026-12-07').children).toHaveLength(2);
    expect(screen.queryByTestId('offer-calendar-dot-2026-12-07')).toBeNull();
    await fireEvent.press(screen.getByTestId('offer-calendar-day-2026-12-03'));
    await waitFor(() => expect(offerService.calendarDayAt).toHaveBeenCalledWith('/v1/my-offers/calendar', '2026-12-03'));
    const house = within(await screen.findByTestId('offer-calendar-offer-4'));
    expect(house.getByText('Maison Bonapriso')).toBeTruthy();
    expect(house.getByText('Location · Maison · Douala')).toBeTruthy();
    // Les textes en entier, sans troncature (« ne pas tronquer les textes »).
    expect(screen.getByTestId('offer-calendar-offer-4-title').props.numberOfLines).toBeUndefined();
    expect(screen.getByTestId('offer-calendar-offer-4-subtitle').props.numberOfLines).toBeUndefined();
    expect(StyleSheet.flatten(house.getByText('En conflit').parent?.props.style)).toMatchObject({ backgroundColor: TONE_COLORS.danger });
    expect(house.getByText('2 en attente')).toBeTruthy();
    expect(within(screen.getByTestId('offer-calendar-offer-5')).getByText('1 acceptée')).toBeTruthy();
    // Plus de demandes ni de boutons ici : on répond dans le calendrier de l'offre, ouvert sur ce jour.
    expect(screen.queryByText('Awa')).toBeNull();
    expect(screen.queryByTestId('offer-calendar-day-action')).toBeNull();
    await fireEvent.press(screen.getByTestId('offer-calendar-offer-4'));
    expect(router.push).toHaveBeenCalledWith('/offers/4/calendar?day=2026-12-03');
    // Un jour seulement bloqué : la ligne de l'offre, pas « Aucune demande ».
    await fireEvent.press(screen.getByTestId('offer-calendar-day-2026-12-26'));
    const blocked = within(await screen.findByTestId('offer-calendar-offer-5')).getByText('Indisponible');
    // Anthracite, visible (décision 2026-12-02-bloque-anthracite).
    expect(StyleSheet.flatten(blocked.parent?.props.style)).toMatchObject({ backgroundColor: TONE_COLORS.blocked });
    expect(JSON.stringify(screen.toJSON())).toContain('"backgroundColor":"#3C4048"');
    expect(screen.queryByTestId('offer-calendar-day-empty')).toBeNull();
  });
});
