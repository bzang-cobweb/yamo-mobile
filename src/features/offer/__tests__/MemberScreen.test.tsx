import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Linking } from 'react-native';
import { router } from 'expo-router';

import { ApiError } from '@/shared/api/errors';
import { TEST_I18N } from '@/shared/i18n/test-messages';
import { I18nContext } from '@/shared/i18n/I18nContext';
import { resetServedSheets, servedSheets } from '@/shared/navigation/served';

import { MemberSheet, memberIdOf } from '../components/MemberSheet';
import { MemberScreen } from '../screens/MemberScreen';
import { offerService } from '../services/OfferService';

jest.mock('@/shared/config', () => ({ API_URL: 'http://api.test' }));
jest.mock('expo-symbols', () => ({ SymbolView: () => null }));
jest.mock('expo-router', () => ({ router: { back: jest.fn(), push: jest.fn(), canGoBack: () => true }, useFocusEffect: jest.fn(), useRootNavigationState: () => undefined, useNavigationContainerRef: () => ({ getRootState: () => undefined, dispatch: jest.fn() }) }));
// Le contenu d'un formulaire est testé à part : ici, où il s'ouvre.
jest.mock('@/features/auth/screens/ProfileFormScreen', () => ({
  formTitle: (definition?: { navigation_title?: string | null }) => definition?.navigation_title ?? '',
  profileContentStyle: {},
  ProfileForm: () => null,
}));
jest.mock('react-native-safe-area-context', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');

  return { SafeAreaView: View, SafeAreaProvider: View, useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }) };
});

async function show() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  await render(
    <QueryClientProvider client={client}>
      <I18nContext.Provider value={TEST_I18N}>
        <MemberScreen id="37" />
      </I18nContext.Provider>
    </QueryClientProvider>,
  );
}

describe('MemberScreen (décision 2026-11-19-page-membre)', () => {
  afterEach(() => jest.restoreAllMocks());

  it('sa photo ou ses initiales, son nom, « Membre depuis », sa présentation et ses informations', async () => {
    const member = jest.spyOn(offerService, 'member').mockResolvedValue({
      title: 'Profil',
      name: 'Paul Etoa',
      initials: 'PE',
      photo: null,
      since: 'Membre depuis mars 2026',
      description: 'Réalisateur de clips.',
      facts: [
        { label: 'Ville', value: 'Douala' },
        { label: 'Séjours', value: '2' },
      ],
    });
    await show();

    expect(await screen.findByTestId('member-name')).toHaveTextContent('Paul Etoa');
    expect(member).toHaveBeenCalledWith('37', false);
    expect(screen.getByText('Profil')).toBeTruthy();
    // Sans photo, l'icône d'utilisateur, plus les initiales (décision web 2026-12-12-profil-en-panneau).
    expect(screen.getByTestId('avatar-icon')).toBeTruthy();
    expect(screen.queryByTestId('avatar-initials')).toBeNull();
    expect(screen.getByText('Membre depuis mars 2026')).toBeTruthy();
    expect(screen.getByTestId('member-description')).toHaveTextContent('Réalisateur de clips.');
    expect(screen.getByTestId('member-fact-Séjours')).toHaveTextContent('Séjours2');
  });

  it('ses biens en carrousel, la flèche ouvre la liste entière (décision 2026-12-07-afficher-mes-biens)', async () => {
    jest.spyOn(offerService, 'member').mockResolvedValue({
      title: 'Profil',
      name: 'paul.etoa',
      initials: 'PE',
      photo: null,
      since: 'Membre depuis mars 2026',
      description: null,
      facts: [],
      offers: {
        title: 'Ses biens',
        link: '/members/37/offers',
        items: [
          { id: '5', title: 'Studio', subtitle: null, image: null, rating: null, highlight: null, edit: null, delete: null, link: '/offers/5' },
          { id: '6', title: 'Villa', subtitle: null, image: null, rating: null, highlight: null, edit: null, delete: null, link: '/offers/6' },
        ],
      },
    });
    await show();

    expect(await screen.findByTestId('member-offers')).toHaveTextContent(/^Ses biens/);
    expect(screen.getByTestId('member-offers-item-5')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('member-offers-see-all'));
    expect(router.push).toHaveBeenCalledWith('/members/37/offers');
  });

  it('sans biens à montrer, pas de carrousel', async () => {
    jest.spyOn(offerService, 'member').mockResolvedValue({ title: 'Profil', name: 'paul.etoa', initials: 'PE', photo: null, since: 'Membre depuis mars 2026', description: null, facts: [], offers: null });
    await show();

    expect(await screen.findByTestId('member-name')).toBeTruthy();
    expect(screen.queryByTestId('member-offers')).toBeNull();
  });

  it('son téléphone, servi après une réservation acceptée, s’appelle (décision web 2026-12-19-telephone-sans-email)', async () => {
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    jest.spyOn(offerService, 'member').mockResolvedValue({
      title: '',
      name: 'paul.etoa',
      initials: 'PE',
      photo: null,
      since: '',
      description: null,
      facts: [{ label: 'Téléphone', value: '+237 6 90 00 00 01', link: 'tel:+237690000001' }],
      offers: null,
    });
    await show();

    const link = await screen.findByTestId('member-fact-Téléphone-link');
    (router.push as jest.Mock).mockClear();
    await fireEvent.press(link);

    expect(screen.getByText('+237 6 90 00 00 01')).toBeTruthy();
    expect(open).toHaveBeenCalledWith('tel:+237690000001');
    expect(router.push).not.toHaveBeenCalled();
  });

  it('« Signaler », servi, ouvre son formulaire dans un panneau (décision web 2026-12-20-signaler-un-membre)', async () => {
    resetServedSheets();
    jest.spyOn(offerService, 'member').mockResolvedValue({
      title: '',
      name: 'paul.etoa',
      initials: 'PE',
      photo: null,
      since: '',
      description: null,
      facts: [],
      offers: null,
      report: { label: 'Signaler', form: 'member.report', record: '37', opens_in: 'sheet' },
    });
    await show();

    await fireEvent.press(await screen.findByTestId('member-link-0'));

    expect(screen.getByTestId('member-link-0')).toHaveTextContent('Signaler');
    expect(servedSheets().map((sheet) => sheet.target)).toEqual([{ kind: 'form', form: 'member.report', record: '37' }]);
  });

  it('une fois le signalement envoyé, la page se recharge : « Voir mon signalement » sans relancer (contrat web 2026-12-20-suivi-des-signalements)', async () => {
    resetServedSheets();
    const base = { title: '', name: 'paul.etoa', initials: 'PE', photo: null, since: '', description: null, facts: [], offers: null };
    const member = jest
      .spyOn(offerService, 'member')
      .mockResolvedValueOnce({ ...base, report: { label: 'Signaler', form: 'member.report', record: '37', opens_in: 'sheet' } })
      .mockResolvedValue({ ...base, report: { label: 'Voir mon signalement', link: '/conversations/abc', opens_in: 'page' } });
    await show();

    await fireEvent.press(await screen.findByTestId('member-link-0'));
    await act(async () => servedSheets()[0].onDone?.('Merci, votre signalement a été transmis à l’équipe.'));

    expect(await screen.findByText('Voir mon signalement')).toBeTruthy();
    expect(member).toHaveBeenCalledTimes(2);
  });

  it('les liens servis en bas, dans l’ordre : « Signaler », « Bloquer » ouvre sa confirmation (contrat web 2026-12-20-bloquer-un-membre)', async () => {
    resetServedSheets();
    jest.spyOn(offerService, 'member').mockResolvedValue({
      title: '',
      name: 'paul.etoa',
      initials: 'PE',
      photo: null,
      since: '',
      description: null,
      facts: [],
      offers: null,
      links: [
        { label: 'Signaler', form: 'member.report', record: '37', opens_in: 'sheet' },
        { label: 'Bloquer', form: 'member.block', record: '37', opens_in: 'sheet' },
      ],
    });
    await show();

    expect(await screen.findByTestId('member-link-0')).toHaveTextContent('Signaler');
    await fireEvent.press(screen.getByTestId('member-link-1'));

    expect(screen.getByTestId('member-link-1')).toHaveTextContent('Bloquer');
    expect(servedSheets().map((sheet) => sheet.target)).toEqual([{ kind: 'form', form: 'member.block', record: '37' }]);
  });

  it('sans « Signaler » servi (son propre profil), pas de lien', async () => {
    jest.spyOn(offerService, 'member').mockResolvedValue({ title: '', name: 'moi', initials: 'M', photo: null, since: '', description: null, facts: [], offers: null });
    await show();

    expect(await screen.findByTestId('member-name')).toBeTruthy();
    expect(screen.queryByTestId('member-link-0')).toBeNull();
  });

  it('une erreur propose de réessayer', async () => {
    jest.spyOn(offerService, 'member').mockRejectedValue(new Error('boom'));
    await show();

    // Deux nouvelles tentatives avant l'erreur (useMember).
    expect(await screen.findByTestId('member-error', {}, { timeout: 5000 })).toBeTruthy();
  });

  it('dans un panneau : le même profil, sans ses biens (décision web 2026-12-12-profil-en-panneau)', async () => {
    jest.spyOn(offerService, 'member').mockResolvedValue({
      title: 'Profil',
      name: 'Paul Etoa',
      initials: 'PE',
      photo: null,
      since: '',
      description: null,
      facts: [{ label: 'Séjours', value: '2' }],
      offers: { title: 'Ses biens', link: null, items: [{ id: '5', title: 'Studio', subtitle: null, image: null, rating: null, highlight: null, edit: null, delete: null, link: '/offers/5' }] },
    });
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    await render(
      <QueryClientProvider client={client}>
        <I18nContext.Provider value={TEST_I18N}>
          <MemberSheet member={{ id: '37', title: 'Annonceur', booking: '1616' }} onClose={jest.fn()} />
        </I18nContext.Provider>
      </QueryClientProvider>,
    );

    expect(await screen.findByTestId('member-name')).toHaveTextContent('Paul Etoa');
    // Titré du libellé du bloc qui l'ouvre (« mettre client ou annonceur comme titre », décision web
    // 2026-12-19-panneau-membre-titre-du-bloc).
    expect(screen.getByTestId('member-sheet-heading')).toHaveTextContent('Annonceur');
    // La réservation d'où il est ouvert, renvoyée au serveur : son rôle et son téléphone (décision web
    // 2026-12-19-telephone-de-cette-reservation).
    expect(offerService.member).toHaveBeenCalledWith('37', true, '1616');
    expect(screen.getByTestId('member-fact-Séjours')).toBeTruthy();
    expect(screen.getByTestId('avatar-icon')).toBeTruthy();
    expect(screen.queryByTestId('member-offers')).toBeNull();
  });

  it('dans un panneau, « Débloquer » ouvre son formulaire par-dessus, dans la même fenêtre, pas une seconde (« tout l’écran plante »)', async () => {
    resetServedSheets();
    jest.spyOn(offerService, 'member').mockResolvedValue({
      title: '',
      name: 'paul.etoa',
      initials: 'PE',
      photo: null,
      since: '',
      description: null,
      facts: [],
      offers: null,
      links: [{ label: 'Débloquer', form: 'member.block', record: '37', opens_in: 'sheet' }],
    });
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    await render(
      <QueryClientProvider client={client}>
        <I18nContext.Provider value={TEST_I18N}>
          <MemberSheet member={{ id: '37', title: 'Client', booking: '1616' }} onClose={jest.fn()} />
        </I18nContext.Provider>
      </QueryClientProvider>,
    );

    await fireEvent.press(await screen.findByTestId('member-link-0'));

    expect(servedSheets()).toEqual([]);
    expect(await screen.findByTestId('member-sheet-form')).toBeTruthy();
  });

  it('dans un panneau, « Voir le profil » ferme le panneau puis ouvre sa page', async () => {
    jest.spyOn(offerService, 'member').mockResolvedValue({
      title: '',
      name: 'paul.etoa',
      initials: 'PE',
      photo: null,
      since: '',
      description: null,
      facts: [],
      offers: null,
      links: [{ label: 'Voir le profil', link: '/members/37', opens_in: 'page' }],
    });
    const close = jest.fn();
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    await render(
      <QueryClientProvider client={client}>
        <I18nContext.Provider value={TEST_I18N}>
          <MemberSheet member={{ id: '37', title: 'Client', booking: '1616' }} onClose={close} />
        </I18nContext.Provider>
      </QueryClientProvider>,
    );
    (router.push as jest.Mock).mockClear();

    await fireEvent.press(await screen.findByTestId('member-link-0'));

    expect(close).toHaveBeenCalled();
    expect(router.push).toHaveBeenCalledWith({ pathname: '/members/[id]', params: { id: '37' } });
  });

  it('ouvert sans libellé (un nom dans un fil) : sans titre ni bordure (décision web 2026-12-14-profil-panneau-sans-titre)', async () => {
    jest.spyOn(offerService, 'member').mockResolvedValue({ title: '', name: 'Paul Etoa', initials: 'PE', photo: null, since: '', description: null, facts: [], offers: null });
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    await render(
      <QueryClientProvider client={client}>
        <I18nContext.Provider value={TEST_I18N}>
          <MemberSheet member={{ id: '37' }} onClose={jest.fn()} />
        </I18nContext.Provider>
      </QueryClientProvider>,
    );

    expect(await screen.findByTestId('member-name')).toHaveTextContent('Paul Etoa');
    expect(screen.queryByTestId('member-sheet-heading')).toBeNull();
  });

  it("une page qui ne s'ouvre plus (compte suspendu) : un texte clair, sans « Réessayer » (contrat 2026-12-20-suspension-et-suite-des-signalements)", async () => {
    jest.spyOn(offerService, 'member').mockRejectedValue(new ApiError(404, 'Not Found'));
    await show();

    expect(await screen.findByTestId('member-unavailable')).toBeTruthy();
    expect(screen.queryByTestId('member-retry')).toBeNull();
  });

  it("dans un panneau, une page qui ne s'ouvre plus : le même texte, plus d'attente sans fin", async () => {
    jest.spyOn(offerService, 'member').mockRejectedValue(new ApiError(404, 'Not Found'));
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    await render(
      <QueryClientProvider client={client}>
        <I18nContext.Provider value={TEST_I18N}>
          <MemberSheet member={{ id: '37' }} onClose={jest.fn()} />
        </I18nContext.Provider>
      </QueryClientProvider>,
    );

    expect(await screen.findByTestId('member-sheet-unavailable')).toBeTruthy();
    expect(screen.queryByTestId('member-sheet-loading')).toBeNull();
  });

  it('un lien de membre se reconnaît à son chemin', () => {
    expect([memberIdOf('/members/37'), memberIdOf('/members/37/offers'), memberIdOf('/offers/5'), memberIdOf(null)]).toEqual(['37', null, null, null]);
  });
});
