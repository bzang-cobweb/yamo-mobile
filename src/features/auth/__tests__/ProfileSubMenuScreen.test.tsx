import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Alert } from 'react-native';
import { router } from 'expo-router';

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
const mockRefetch = jest.fn();
jest.mock('../hooks/useProfileSubMenu', () => ({
  useProfileSubMenu: () => ({ data: mockSubMenu, refetch: mockRefetch }),
}));
const mockSubmit = jest.fn();
jest.mock('../services/ProfileFormService', () => ({
  ...jest.requireActual<typeof import('../services/ProfileFormService')>('../services/ProfileFormService'),
  profileFormService: { submit: (...args: unknown[]) => mockSubmit(...args) },
}));
const mockShowToast = jest.fn();
jest.mock('@/shared/components/Toast', () => ({ showToast: (...args: unknown[]) => mockShowToast(...args) }));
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
        { key: 'email', label: "Changer d'adresse e-mail", form: 'auth.profile.email', icon: { ios: 'envelope', android: 'mail' } },
      ],
    };
    await show();

    expect(screen.getByText('Informations personnelles')).toBeTruthy();
    expect(screen.getAllByTestId(/^profile-link-[a-z]+$/).map((link) => link.props.testID)).toEqual(['profile-link-details', 'profile-link-email']);
    expect(screen.getByTestId('profile-link-email-icon')).toBeTruthy();
    expect(mockRefetch).toHaveBeenCalled();
    await fireEvent.press(screen.getByTestId('profile-link-email'));
    expect(router.push).toHaveBeenCalledWith({ pathname: '/profile/[form]', params: { form: 'auth.profile.email' } });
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
        { key: 'before', label: 'Description (avant)', info: true, description: 'Un long texte qui doit rester entier, sur plusieurs lignes.' },
      ],
    };
    await show();

    expect(screen.getByTestId('profile-link-price-description').props.numberOfLines).toBe(1);
    expect(screen.getByTestId('profile-link-before-description').props.numberOfLines).toBeUndefined();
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
    expect(router.push).toHaveBeenCalledWith({ pathname: '/profile/menu/[menu]', params: { menu: 'partner.4.info' } });
  });

  it('un lien ouvre un écran servi, ou un formulaire lié à un enregistrement et à une étape (décision 2026-12-05-page-partenaire)', async () => {
    mockSubMenu = {
      title: 'Informations',
      data: [
        { key: 'messages', label: 'Messages', link: '/notifications/abc' },
        { key: 'contact', label: 'Contact', form: 'partner.partner', record: '4', params: { step: 'contact' }, description: 'awa@example.test' },
      ],
    };
    await show();

    expect(screen.queryByTestId('profile-submenu-header')).toBeNull();
    await fireEvent.press(screen.getByTestId('profile-link-messages'));
    expect(router.push).toHaveBeenCalledWith('/notifications/abc');
    await fireEvent.press(screen.getByTestId('profile-link-contact'));
    expect(router.push).toHaveBeenCalledWith({ pathname: '/profile/[form]', params: { step: 'contact', form: 'partner.partner', record: '4' } });
  });

  it('sans logo, l’icône d’image manquante ; dessous, le lien servi ouvre le formulaire du logo (décision 2026-12-05-page-partenaire-logo)', async () => {
    mockSubMenu = {
      title: 'Chez Awa',
      header: { image: null, image_placeholder: true, link: { key: 'logo', label: 'Ajouter un logo', form: 'partner.partner', record: '4.logo' }, title: 'Chez Awa' },
      data: [],
    };
    await show();

    expect(screen.queryByTestId('profile-submenu-header-image')).toBeNull();
    expect(screen.getByTestId('profile-submenu-header-image-empty')).toBeTruthy();
    expect(screen.getByTestId('profile-submenu-header-link')).toHaveTextContent(/^Ajouter un logo$/);
    await fireEvent.press(screen.getByTestId('profile-submenu-header-link'));
    expect(router.push).toHaveBeenCalledWith({ pathname: '/profile/[form]', params: { form: 'partner.partner', record: '4.logo' } });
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
    mockSubMenu = { title: 'Meubles Akwa', footer: { label: 'Prolonger', form: 'subscription.extend', record: 'partner.10' }, data: [] };
    await show();

    expect(screen.getByTestId('profile-submenu-footer')).toHaveTextContent('Prolonger');
    await fireEvent.press(screen.getByTestId('profile-submenu-footer'));
    expect(router.push).toHaveBeenCalledWith({ pathname: '/profile/[form]', params: { form: 'subscription.extend', record: 'partner.10' } });
  });

  it('un second bouton servi, à gauche : « Refuser » à côté d’« Accepter » (décision 2026-12-07-page-demande)', async () => {
    mockSubMenu = {
      title: 'Demande de séjour',
      footer: { label: 'Accepter', form: 'offer.booking.accept', record: '12', secondary: { label: 'Refuser', form: 'offer.booking.refuse', record: '12', destructive: true } },
      data: [],
    };
    await show();

    expect(screen.getByTestId('profile-submenu-footer')).toHaveTextContent('Accepter');
    expect(screen.getByTestId('profile-submenu-footer-secondary')).toHaveTextContent('Refuser');
    await fireEvent.press(screen.getByTestId('profile-submenu-footer-secondary'));
    expect(router.push).toHaveBeenCalledWith({ pathname: '/profile/[form]', params: { form: 'offer.booking.refuse', record: '12' } });
    await fireEvent.press(screen.getByTestId('profile-submenu-footer'));
    expect(router.push).toHaveBeenCalledWith({ pathname: '/profile/[form]', params: { form: 'offer.booking.accept', record: '12' } });
  });

  it('un sous-menu servi en panneau s’ouvre par-dessus la page, sans changer d’écran (décision 2026-12-07-statistiques-en-panneau)', async () => {
    mockSubMenu = { title: 'Studio', data: [{ key: 'statistics', label: 'Statistiques', menu: 'offer.12.stats', opens_in: 'sheet' }] };
    await show();

    await fireEvent.press(screen.getByTestId('profile-link-statistics'));
    expect(router.push).not.toHaveBeenCalled();
    expect(screen.getByTestId('profile-submenu-sheet')).toBeTruthy();
  });

  it('sans bouton servi, ou un bouton inconnu : rien en bas', async () => {
    mockSubMenu = { title: 'Page', footer: { label: 'X', method: 'GET', endpoint: 'https://example.test' }, data: [] };
    await show();
    expect(screen.queryByTestId('profile-submenu-footer')).toBeNull();
  });
});
