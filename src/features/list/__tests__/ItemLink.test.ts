import { ITEM_LINK } from '../services/ListService';

// Les écrans qu'un item peut ouvrir (décision 2026-12-05-page-partenaire pour les sous-menus servis).
jest.mock('@/shared/config', () => ({ API_URL: 'http://api.test' }));

describe('ITEM_LINK', () => {
  it('accepte une fiche, une notification et un sous-menu servi', () => {
    expect(ITEM_LINK.test('/offers/12')).toBe(true);
    expect(ITEM_LINK.test('/offers/12/calendar')).toBe(true);
    expect(ITEM_LINK.test('/notifications/120a1d3e-d393-4faf-9cf1-54c475105612')).toBe(true);
    expect(ITEM_LINK.test('/pages/partner.12')).toBe(true);
    // L'ancien chemin, des liens déjà envoyés (décision web 2026-12-19-routes-forms-et-pages).
    expect(ITEM_LINK.test('/profile/menu/partner.12')).toBe(true);
  });

  it('accepte un formulaire servi sur un enregistrement (décision 2026-12-07-calendrier-panneau-demande)', () => {
    expect(ITEM_LINK.test('/forms/offer.booking.calendar?record=12')).toBe(true);
    expect(ITEM_LINK.test('/forms/offer.booking.calendar')).toBe(false);
    expect(ITEM_LINK.test('/profile/offer.booking.calendar?record=12')).toBe(true);
    expect(ITEM_LINK.test('/profile/offer.booking.calendar')).toBe(false);
    expect(ITEM_LINK.test('/profile/offer.booking.calendar?record=')).toBe(false);
    expect(ITEM_LINK.test('/profile/offer.booking.calendar?record=12&x=1')).toBe(false);
  });

  it('refuse le reste', () => {
    expect(ITEM_LINK.test('https://example.test/offers/12')).toBe(false);
    expect(ITEM_LINK.test('/pages/')).toBe(false);
    expect(ITEM_LINK.test('/pages/partner.12/x')).toBe(false);
    expect(ITEM_LINK.test('/profile/menu/')).toBe(false);
    expect(ITEM_LINK.test('/profile/menu/partner.12/x')).toBe(false);
    expect(ITEM_LINK.test('/offers/abc')).toBe(false);
  });
});
