import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Alert, StyleSheet } from 'react-native';
import { router } from 'expo-router';

import * as filters from '@/features/list/utils/filters';
import { TEST_I18N } from '@/shared/i18n/test-messages';
import { I18nContext } from '@/shared/i18n/I18nContext';

import { ProfileSubMenuScreen } from '../screens/ProfileSubMenuScreen';
import type { ProfileSubMenu } from '../types';

// Un sous-menu du profil (décision 2026-11-27-menu-profil-icones-sous-menus).
jest.mock('@/shared/config', () => ({ API_URL: 'http://api.test' }));
jest.mock('react-native-safe-area-context', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');

  return { SafeAreaView: View, SafeAreaProvider: View, useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }) };
});
let mockSubMenu: ProfileSubMenu | undefined;
// Un sous-menu par nom, pour un panneau ouvert depuis la page ; sinon `mockSubMenu`.
let mockSubMenus: Record<string, ProfileSubMenu> = {};
const mockRefetch = jest.fn();
jest.mock('../hooks/useProfileSubMenu', () => ({
  useProfileSubMenu: (menu: string) => ({ data: mockSubMenus[menu] ?? mockSubMenu, refetch: mockRefetch }),
}));
const mockSubmit = jest.fn();
jest.mock('../services/ProfileFormService', () => ({
  ...jest.requireActual<typeof import('../services/ProfileFormService')>('../services/ProfileFormService'),
  profileFormService: { submit: (...args: unknown[]) => mockSubmit(...args) },
}));
const mockShowToast = jest.fn();
jest.mock('@/shared/components/Toast', () => ({ showToast: (...args: unknown[]) => mockShowToast(...args) }));
jest.mock('@/features/form/components/FormSheet', () => {
  const { Text } = jest.requireActual<typeof import('react-native')>('react-native');

  return { FormSheet: ({ link }: { link: string | null }) => (link === null ? null : <Text testID="form-sheet">{link}</Text>) };
});
jest.mock('@/features/list/components/ListSheet', () => {
  const { Text } = jest.requireActual<typeof import('react-native')>('react-native');

  return { ListSheet: ({ list, filter }: { list: string; filter?: Record<string, string> }) => <Text testID="list-sheet">{`${list} ${JSON.stringify(filter ?? {})}`}</Text> };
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
      <ProfileSubMenuScreen menu="personal" />
    </I18nContext.Provider>,
  );
}

describe('ProfileSubMenuScreen', () => {
  beforeEach(() => jest.clearAllMocks());

  it('le titre servi dans l’en-tête, les liens dans l’ordre avec leur icône ; un lien ouvre son formulaire', async () => {
    mockSubMenu = {
      title: 'Informations personnelles',
      data: [
        { key: 'details', label: 'Mes informations', form: 'auth.profile.personal', icon: { ios: 'person', android: 'person' } },
        { key: 'email', label: "Changer d'adresse e-mail", form: 'auth.profile.email', opens_in: 'modal', icon: { ios: 'envelope', android: 'mail' } },
      ],
    };
    await show();

    expect(screen.getByText('Informations personnelles')).toBeTruthy();
    expect(screen.getAllByTestId(/^profile-link-[a-z]+$/).map((link) => link.props.testID)).toEqual(['profile-link-details', 'profile-link-email']);
    expect(screen.getByTestId('profile-link-email-icon')).toBeTruthy();
    expect(mockRefetch).toHaveBeenCalled();
    await fireEvent.press(screen.getByTestId('profile-link-email'));
    expect(router.push).toHaveBeenCalledWith({ pathname: '/forms/[form]', params: { form: 'auth.profile.email' } });
  });

  it('un lien destructif (« Supprimer » un pack) : un simple lien rouge, centré, sans icône ni chevron ; il ouvre son formulaire en panneau', async () => {
    mockSubMenu = {
      title: 'Pack',
      data: [
        { key: 'name', label: 'Nom', form: 'subscription.pack.rename', record: '4', opens_in: 'sheet', icon: { ios: 'pencil', android: 'edit' } },
        { key: 'remove', label: 'Supprimer', form: 'subscription.pack.delete', record: '4', opens_in: 'sheet', destructive: true },
      ],
    };
    await show();

    const remove = screen.getByTestId('profile-link-remove');
    expect(remove).toHaveTextContent('Supprimer');
    expect(StyleSheet.flatten(remove.props.style)).toMatchObject({ alignSelf: 'center' });
    expect(StyleSheet.flatten(remove.props.style).backgroundColor).toBeUndefined();
    expect(StyleSheet.flatten(screen.getByText('Supprimer').props.style)).toMatchObject({ color: expect.any(String) });
    expect(screen.queryByTestId('profile-link-remove-icon')).toBeNull();
    await fireEvent.press(remove);
    expect(screen.getByTestId('form-sheet')).toHaveTextContent('/forms/subscription.pack.delete?record=4');
  });

  it('chaque lien porte sa ligne grise servie, en petit sous le libellé (contrat 2026-11-28-panneau-et-profil)', async () => {
    mockSubMenu = {
      title: 'Informations personnelles',
      data: [
        { key: 'preferred-name', label: "Prénom d'usage", form: 'auth.profile.preferred-name', description: 'jdupont' },
        { key: 'email', label: 'Adresse e-mail', form: 'auth.profile.email', description: 'Non renseigné' },
        { key: 'avatar', label: 'Photo', form: 'auth.profile.avatar' },
      ],
    };
    await show();

    expect(screen.getByTestId('profile-link-preferred-name-description')).toHaveTextContent('jdupont');
    expect(screen.getByTestId('profile-link-email-description')).toHaveTextContent('Non renseigné');
    expect(screen.queryByTestId('profile-link-avatar-description')).toBeNull();
  });

  it('la ligne grise d’un lien tient sur une ligne ; celle d’une ligne à lire garde tout son texte (décision 2026-12-05-menu-deuxieme-ligne-coupee)', async () => {
    mockSubMenu = {
      title: 'Informations',
      data: [
        { key: 'price', label: 'Prix et disponibilité', form: 'offer.offer', record: '2.4', description: 'Loyer, Charges mensuelles, Caution, Avance de loyer, Disponible dès le, Statut' },
        { key: 'dates', label: 'Dates', form: 'offer.booking.edit', record: '7', opens_in: 'sheet', description: 'Arrivée : 4 janv.\nDépart : 11 janv.', description_full: true },
        { key: 'before', label: 'Description (avant)', info: true, description: 'Un long texte qui doit rester entier, sur plusieurs lignes.' },
      ],
    };
    await show();

    expect(screen.getByTestId('profile-link-price-description').props.numberOfLines).toBe(1);
    expect(screen.getByTestId('profile-link-before-description').props.numberOfLines).toBeUndefined();
    // Un lien à qui le serveur demande tout son texte (décision web 2026-12-28-dates-entieres).
    expect(screen.getByTestId('profile-link-dates-description').props.numberOfLines).toBeUndefined();
  });

  it('pendant le chargement : un indicateur, aucun lien', async () => {
    mockSubMenu = undefined;
    await show();

    expect(screen.getByTestId('profile-submenu-loading')).toBeTruthy();
    expect(screen.queryAllByTestId(/^profile-link-/)).toHaveLength(0);
  });

  it('un en-tête servi, comme le profil : image, titre, ligne et pastilles avant les liens (décision 2026-12-05-page-partenaire)', async () => {
    mockSubMenu = {
      title: 'Chez Awa',
      header: { image: 'http://api.test/logo.png', title: 'Chez Awa', subtitle: 'Le goût du Wouri', subtitle_lines: 1, tags: [{ label: 'Validé', tone: 'success' }, { label: 'Affiché jusqu’au 3 mars 2027', tone: 'success' }] },
      data: [{ key: 'information', label: 'Informations', menu: 'partner.4.info', icon: { ios: 'info.circle', android: 'info' } }],
    };
    await show();

    expect(screen.getByTestId('profile-submenu-header-image')).toBeTruthy();
    expect(screen.getByTestId('profile-submenu-header-title')).toHaveTextContent(/^Chez Awa$/);
    expect(screen.getByTestId('profile-submenu-header-subtitle')).toHaveTextContent(/Le goût du Wouri/);
    // Le nombre de lignes servi (décision 2026-12-05-page-partenaire-ligne).
    expect(screen.getByTestId('profile-submenu-header-subtitle').props.numberOfLines).toBe(1);
    expect(screen.getByTestId('profile-submenu-header-tag-0')).toHaveTextContent(/Validé/);
    expect(screen.getByTestId('profile-submenu-header-tag-1')).toHaveTextContent(/Affiché jusqu’au/);
    await fireEvent.press(screen.getByTestId('profile-link-information'));
    expect(router.push).toHaveBeenCalledWith({ pathname: '/pages/[page]', params: { page: 'partner.4.info' } });
    // Sans `progress` servi, pas de barre.
    expect(screen.queryByTestId('profile-submenu-header-progress')).toBeNull();
  });

  it('une barre de progression servie sous le titre, remplie de sa part (« proposer une meilleure progression »)', async () => {
    mockSubMenu = {
      title: 'Informations',
      subtitle: 'Appartement longue durée Akwa',
      header: { progress: { value: 0.6, label: '60 %', tone: 'primary' } },
      data: [{ key: 'step-2', label: 'Présentation', form: 'offer.offer', record: '23.2' }],
    };
    await show();

    // Dans la barre du haut, sous le titre, la ligne servie (le titre de l'offre).
    expect(screen.getByTestId('back-header-subtitle')).toHaveTextContent('Appartement longue durée Akwa');
    // La barre seule : ni titre, ni ligne.
    expect(screen.queryByTestId('profile-submenu-header-title')).toBeNull();
    expect(screen.queryByTestId('profile-submenu-header-subtitle')).toBeNull();
    expect(screen.getByTestId('profile-submenu-header-progress')).toHaveProp('accessibilityValue', { min: 0, max: 100, now: 60 });
    expect(screen.getByTestId('profile-submenu-header-progress-fill')).toHaveStyle({ width: '60%' });
    // Le pourcentage servi, écrit dans la partie remplie.
    expect(screen.getByTestId('profile-submenu-header-progress-fill')).toHaveTextContent('60 %');
  });

  it('un lien ouvre un écran servi, ou un formulaire lié à un enregistrement et à une étape (décision 2026-12-05-page-partenaire)', async () => {
    mockSubMenu = {
      title: 'Informations',
      data: [
        { key: 'messages', label: 'Messages', link: '/notifications/abc' },
        { key: 'contact', label: 'Contact', form: 'partner.partner', record: '4', params: { step: 'contact' }, opens_in: 'modal', description: 'awa@example.test' },
      ],
    };
    await show();

    expect(screen.queryByTestId('profile-submenu-header')).toBeNull();
    await fireEvent.press(screen.getByTestId('profile-link-messages'));
    expect(router.push).toHaveBeenCalledWith('/notifications/abc');
    await fireEvent.press(screen.getByTestId('profile-link-contact'));
    expect(router.push).toHaveBeenCalledWith({ pathname: '/forms/[form]', params: { step: 'contact', form: 'partner.partner', record: '4' } });
  });

  it('sans logo, l’icône d’image manquante ; dessous, le lien servi ouvre le formulaire du logo (décision 2026-12-05-page-partenaire-logo)', async () => {
    mockSubMenu = {
      title: 'Chez Awa',
      header: { image: null, image_placeholder: true, link: { key: 'logo', label: 'Ajouter un logo', form: 'partner.partner', record: '4.logo', opens_in: 'modal' }, title: 'Chez Awa' },
      data: [],
    };
    await show();

    expect(screen.queryByTestId('profile-submenu-header-image')).toBeNull();
    expect(screen.getByTestId('profile-submenu-header-image-empty')).toBeTruthy();
    expect(screen.getByTestId('profile-submenu-header-link')).toHaveTextContent(/^Ajouter un logo$/);
    await fireEvent.press(screen.getByTestId('profile-submenu-header-link'));
    expect(router.push).toHaveBeenCalledWith({ pathname: '/forms/[form]', params: { form: 'partner.partner', record: '4.logo' } });
  });

  it('des photos servies : le carrousel de la fiche, qui ouvre la galerie, à la place de l’image (décision web 2026-12-18-reserves-app-espaces-et-galerie)', async () => {
    mockSubMenu = {
      title: 'Annonce',
      header: { image: 'http://api.test/a-list.jpg', photos: ['http://api.test/a.jpg', 'http://api.test/b.jpg'], gallery: ['http://api.test/a-web.jpg', 'http://api.test/b-web.jpg'], image_shape: 'rounded', title: 'Studio' },
      data: [],
    };
    await show();

    expect(screen.queryByTestId('profile-submenu-header-image')).toBeNull();
    await fireEvent(screen.getByTestId('profile-submenu-header-photos'), 'layout', { nativeEvent: { layout: { width: 320, height: 180, x: 0, y: 0 } } });
    expect(screen.getByTestId('offer-photo-0')).toBeTruthy();
    expect(screen.getByTestId('offer-photo-1')).toBeTruthy();
  });

  it('la pastille de la photo, en haut à gauche ; sans photos, avec les autres pastilles (décision web 2026-12-18-page-annonce-statut-sur-photo)', async () => {
    mockSubMenu = {
      title: 'Annonce',
      header: { photos: ['http://api.test/a.jpg'], image_tag: { label: 'Publiée', tone: 'success' }, tags: [{ label: 'Expire le 3 mars 2027', tone: 'success' }], title: 'Studio' },
      data: [],
    };
    await show();

    expect(screen.getByTestId('profile-submenu-header-image-tag')).toHaveTextContent('Publiée');
    expect(StyleSheet.flatten(screen.getByTestId('profile-submenu-header-image-tag').props.style)).toMatchObject({ position: 'absolute', left: expect.any(Number) });
    expect(screen.getAllByTestId(/^profile-submenu-header-tag-/).map((tag) => tag.props.children)).toHaveLength(1);

    mockSubMenu = { title: 'Annonce', header: { photos: [], image_tag: { label: 'Brouillon', tone: 'neutral' }, tags: [], title: 'Studio' }, data: [] };
    await show();
    expect(screen.queryByTestId('profile-submenu-header-image-tag')).toBeNull();
    expect(screen.getByTestId('profile-submenu-header-tag-0')).toHaveTextContent('Brouillon');
  });

  it('une liste servie en panneau (« Avis » d’une réservation, décision web 2026-12-18-page-reservation-avis)', async () => {
    mockSubMenu = {
      title: 'Séjour',
      data: [{ key: 'offer_reviews', label: 'Avis', description: '4,5 · 12 avis', list: 'offer.booking.reviews', filter: { offer: '3' }, opens_in: 'sheet' }],
    };
    await show();

    await fireEvent.press(screen.getByTestId('profile-link-offer_reviews'));
    expect(screen.getByTestId('list-sheet')).toHaveTextContent('offer.booking.reviews {"offer":"3"}');
    expect(router.push).not.toHaveBeenCalled();
  });

  it('un logo carré, entier, aux coins arrondis, avec ou sans logo (décision web 2026-12-14-page-partenaire-logo-carre)', async () => {
    mockSubMenu = { title: 'Partenaire', header: { image: 'http://api.test/logo.png', image_shape: 'square', title: 'Chez Awa' }, data: [] };
    await show();

    const image = screen.getByTestId('profile-submenu-header-image');
    expect(image.props.contentFit).toBe('contain');
    expect(StyleSheet.flatten(image.props.style)).toMatchObject({ width: 96, height: 96, borderRadius: 12 });
    // Renseigné : sans bordure (décision web 2026-12-20-logo-partenaire-sans-bordure).
    expect(StyleSheet.flatten(image.props.style).borderWidth).toBeUndefined();
  });

  it('sans logo, sa place carrée garde sa bordure (décision web 2026-12-20-logo-partenaire-sans-bordure)', async () => {
    mockSubMenu = { title: 'Partenaire', header: { image: null, image_placeholder: true, image_shape: 'square', title: 'Chez Awa' }, data: [] };
    await show();

    expect(StyleSheet.flatten(screen.getByTestId('profile-submenu-header-image-empty').props.style)).toMatchObject({ width: 96, height: 96, borderWidth: 1 });
  });

  it('sans image ni place servie : ni image ni icône', async () => {
    mockSubMenu = { title: 'Page', header: { title: 'Page' }, data: [] };
    await show();

    expect(screen.queryByTestId('profile-submenu-header-image')).toBeNull();
    expect(screen.queryByTestId('profile-submenu-header-image-empty')).toBeNull();
    expect(screen.queryByTestId('profile-submenu-header-link')).toBeNull();
  });

  it('le menu ⋮ servi : « Voir » ouvre l’écran ; « Supprimer » demande, envoie, puis revient avec le message (décision 2026-12-05-page-partenaire-menu)', async () => {
    const alert = jest.spyOn(Alert, 'alert');
    mockSubmit.mockResolvedValue({ kind: 'done' });
    mockSubMenu = {
      title: 'Chez Awa',
      menu: [
        { key: 'public', label: 'Voir la page publique', link: '/partners/4' },
        { key: 'remove', label: 'Supprimer', confirm: 'Supprimer ce partenaire ?', method: 'DELETE', endpoint: '/v1/partners/4', destructive: true, success: { action: 'back', message: 'Partenaire supprimé.' } },
      ],
      data: [],
    };
    await show();

    await fireEvent.press(screen.getByTestId('profile-submenu-menu-toggle'));
    await fireEvent.press(screen.getByTestId('profile-submenu-menu-public'));
    expect(router.push).toHaveBeenCalledWith('/partners/4');

    await fireEvent.press(screen.getByTestId('profile-submenu-menu-toggle'));
    await fireEvent.press(screen.getByTestId('profile-submenu-menu-remove'));
    expect(alert).toHaveBeenCalledWith('Supprimer ce partenaire ?', undefined, expect.any(Array));
    expect(mockSubmit).not.toHaveBeenCalled();
    const buttons = alert.mock.calls[0][2] as { text: string; style: string; onPress?: () => void }[];
    expect(buttons[1]).toMatchObject({ text: 'Supprimer', style: 'destructive' });
    await act(async () => buttons[1].onPress?.());
    expect(mockSubmit).toHaveBeenCalledWith(expect.objectContaining({ method: 'DELETE', endpoint: '/v1/partners/4' }), {});
    expect(mockShowToast).toHaveBeenCalledWith('Partenaire supprimé.');
    expect(router.back).toHaveBeenCalled();
  });

  it('sans menu servi, ou des entrées inconnues : pas de ⋮', async () => {
    mockSubMenu = { title: 'Page', menu: [{ key: 'x', label: 'X', method: 'GET', endpoint: 'https://example.test', success: { action: 'back', message: 'ok' } }], data: [] };
    await show();
    expect(screen.queryByTestId('profile-submenu-menu-toggle')).toBeNull();

    mockSubMenu = { title: 'Page', data: [] };
    await show();
    expect(screen.queryByTestId('profile-submenu-menu-toggle')).toBeNull();
  });

  it('le bouton servi en bas ouvre son formulaire, ici les formules pour prolonger (décision 2026-12-05-page-partenaire-prolonger)', async () => {
    mockSubMenu = { title: 'Meubles Akwa', footer: { label: 'Prolonger', form: 'subscription.extend', record: 'partner.10', opens_in: 'modal' }, data: [] };
    await show();

    expect(screen.getByTestId('profile-submenu-footer')).toHaveTextContent('Prolonger');
    await fireEvent.press(screen.getByTestId('profile-submenu-footer'));
    expect(router.push).toHaveBeenCalledWith({ pathname: '/forms/[form]', params: { form: 'subscription.extend', record: 'partner.10' } });
  });

  it('le bouton servi en bas ouvre une liste, ses filtres déjà choisis ; un texte long passe à la ligne (décision web 2026-12-25-autres-annonces-si-l-annonceur-dit-non)', async () => {
    const setFilterValues = jest.spyOn(filters, 'setFilterValues');
    mockSubMenu = { title: 'Réservation', footer: { label: "Voir d'autres annonces", list: 'offer.browse', filter: { region: '34' } }, data: [] };
    await show();

    expect(StyleSheet.flatten(screen.getByText("Voir d'autres annonces").props.style)).toMatchObject({ textAlign: 'center', flexShrink: 1 });
    await fireEvent.press(screen.getByTestId('profile-submenu-footer'));
    expect(setFilterValues).toHaveBeenCalledWith('offer.browse', { region: '34' });
    expect(router.push).toHaveBeenCalledWith({ pathname: '/lists/[list]', params: { list: 'offer.browse' } });
  });

  it('un second bouton servi, à gauche : « Refuser » à côté d’« Accepter » (décision 2026-12-07-page-demande)', async () => {
    mockSubMenu = {
      title: 'Demande de séjour',
      footer: { label: 'Accepter', form: 'offer.booking.accept', record: '12', opens_in: 'modal', secondary: { label: 'Refuser', form: 'offer.booking.refuse', record: '12', destructive: true, opens_in: 'modal' } },
      data: [],
    };
    await show();

    expect(screen.getByTestId('profile-submenu-footer')).toHaveTextContent('Accepter');
    expect(screen.getByTestId('profile-submenu-footer-secondary')).toHaveTextContent('Refuser');
    // À la même taille, et au milieu même sur deux lignes.
    const styleOf = (label: string) => StyleSheet.flatten(screen.getByText(label).props.style);
    expect(styleOf('Accepter')).toMatchObject({ textAlign: 'center' });
    expect(styleOf('Refuser')).toMatchObject({ textAlign: 'center', fontSize: styleOf('Accepter').fontSize });
    await fireEvent.press(screen.getByTestId('profile-submenu-footer-secondary'));
    expect(router.push).toHaveBeenCalledWith({ pathname: '/forms/[form]', params: { form: 'offer.booking.refuse', record: '12' } });
    await fireEvent.press(screen.getByTestId('profile-submenu-footer'));
    expect(router.push).toHaveBeenCalledWith({ pathname: '/forms/[form]', params: { form: 'offer.booking.accept', record: '12' } });
  });

  it('un sous-menu servi en panneau s’ouvre par-dessus la page, sans changer d’écran (décision 2026-12-07-statistiques-en-panneau)', async () => {
    mockSubMenu = { title: 'Studio', subtitle: 'Appartement longue durée Akwa', data: [{ key: 'statistics', label: 'Statistiques', menu: 'offer.12.stats', opens_in: 'sheet' }] };
    await show();

    await fireEvent.press(screen.getByTestId('profile-link-statistics'));
    expect(router.push).not.toHaveBeenCalled();
    expect(screen.getByTestId('profile-submenu-sheet')).toBeTruthy();
    // Sa ligne servie, sous le titre du panneau (le titre de l'offre sous « Statistiques »).
    expect(screen.getByTestId('profile-submenu-sheet-subtitle')).toHaveTextContent('Appartement longue durée Akwa');
  });

  it('un bouton du bas servi en panneau ouvre son formulaire par-dessus la page (décision 2026-12-08-page-demande-boutons-en-panneau)', async () => {
    mockSubMenu = { title: 'Demande de séjour', footer: { label: 'Annuler', form: 'offer.booking.cancel', record: '12', opens_in: 'sheet', destructive: true }, data: [] };
    await show();

    await fireEvent.press(screen.getByTestId('profile-submenu-footer'));
    expect(router.push).not.toHaveBeenCalled();
    expect(screen.getByTestId('form-sheet')).toHaveTextContent('/forms/offer.booking.cancel?record=12');
  });

  it('une icône servie dans la barre ouvre son lien, ses non lues en pastille (décision 2026-12-08-discussion-dans-la-barre)', async () => {
    mockSubMenu = { title: 'Demande de séjour', bar_action: { key: 'discussion', label: 'Discussion', icon: { ios: 'bubble.left.and.bubble.right', android: 'forum' }, link: '/notifications/abc', badge: 2 }, data: [] };
    await show();

    expect(screen.getByTestId('profile-submenu-bar-discussion-badge')).toHaveTextContent('2');
    await fireEvent.press(screen.getByTestId('profile-submenu-bar-discussion'));
    expect(router.push).toHaveBeenCalledWith('/notifications/abc');
  });

  it('sans non lues : l’icône sans pastille', async () => {
    mockSubMenu = { title: 'Demande de séjour', bar_action: { key: 'discussion', label: 'Discussion', icon: { ios: 'bubble.left.and.bubble.right', android: 'forum' }, link: '/notifications/abc', badge: null }, data: [] };
    await show();

    expect(screen.getByTestId('profile-submenu-bar-discussion')).toBeTruthy();
    expect(screen.queryByTestId('profile-submenu-bar-discussion-badge')).toBeNull();
  });

  it('un bouton du bas ouvre un sous-menu en panneau, à sa hauteur, et son bouton ouvre le formulaire (décision 2026-12-08-accepter-conflits-en-panneau)', async () => {
    mockSubMenu = { title: 'Demande de séjour', footer: { label: 'Accepter', menu: 'booking.12.conflicts', opens_in: 'sheet' }, data: [] };
    mockSubMenus = {
      'booking.12.conflicts': {
        title: '1 demande en conflit',
        fit_content: true,
        data: [{ key: 'conflict-13', label: 'demo.visiteur2', description: 'Séjour · du 18 au 21 déc.', link: '/pages/booking.13' }],
        footer: { label: 'Confirmer', form: 'offer.booking.accept', record: '12', opens_in: 'sheet' },
      },
    };
    await show();

    await fireEvent.press(screen.getByTestId('profile-submenu-footer'));
    expect(router.push).not.toHaveBeenCalled();
    expect(screen.getByTestId('profile-submenu-sheet')).toBeTruthy();
    expect(screen.getByTestId('profile-link-conflict-13')).toBeTruthy();
    // « Confirmer », sous les lignes du panneau : le formulaire par-dessus.
    await fireEvent.press(screen.getAllByText('Confirmer')[0]);
    expect(screen.getAllByTestId('form-sheet').map((sheet) => sheet.props.children)).toContain('/forms/offer.booking.accept?record=12');
    mockSubMenus = {};
  });

  it('un lien servi en panneau vers un formulaire l’ouvre par-dessus la page : « Votre avis » (décision 2026-12-08-bloc-avis-toujours)', async () => {
    mockSubMenu = { title: 'Demande de séjour', data: [{ key: 'review', label: 'Votre avis', description: 'Laisser un avis', form: 'offer.review', record: '12', opens_in: 'sheet' }] };
    await show();

    await fireEvent.press(screen.getByTestId('profile-link-review'));
    expect(router.push).not.toHaveBeenCalled();
    expect(screen.getByTestId('form-sheet')).toHaveTextContent('/forms/offer.review?record=12');
  });

  it('dans un sous-menu en panneau : un formulaire servi en panneau s’ouvre par-dessus ; un autre écran ferme d’abord le panneau (décision web 2026-12-13-invitation-recue-en-panneau)', async () => {
    mockSubMenu = { title: 'Invitations reçues', data: [{ key: 'invitation-7', label: 'Énergie Solaire CM', menu: 'invitations.7', opens_in: 'sheet' }] };
    mockSubMenus = {
      'invitations.7': {
        title: 'Énergie Solaire CM',
        data: [
          { key: 'partner', label: 'Voir la page publique', link: '/partners/15' },
          { key: 'decline', label: 'Refuser', link: '/forms/partner.invitation.decline?record=7', form: 'partner.invitation.decline', record: '7', opens_in: 'sheet' },
        ],
      },
    };
    await show();

    await fireEvent.press(screen.getByTestId('profile-link-invitation-7'));
    expect(screen.getByTestId('profile-submenu-sheet')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('profile-link-decline'));
    expect(router.push).not.toHaveBeenCalled();
    expect(screen.getAllByTestId('form-sheet').map((sheet) => sheet.props.children)).toContain('/forms/partner.invitation.decline?record=7');

    await fireEvent.press(screen.getByTestId('profile-link-partner'));
    expect(screen.queryByTestId('profile-submenu-sheet')).toBeNull();
    expect(router.push).toHaveBeenCalled();
    mockSubMenus = {};
  });

  it('sans bouton servi, ou un bouton inconnu : rien en bas', async () => {
    mockSubMenu = { title: 'Page', footer: { label: 'X', method: 'GET', endpoint: 'https://example.test' }, data: [] };
    await show();
    expect(screen.queryByTestId('profile-submenu-footer')).toBeNull();
  });
});
