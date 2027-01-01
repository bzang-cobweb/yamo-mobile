jest.mock('@/shared/config', () => ({ API_URL: 'http://api.test' }));

import { formLink } from '../components/FormSheet';

describe('formLink (décision 2026-11-26-formulaires-en-panneau)', () => {
  it('lit le formulaire et son enregistrement', () => {
    expect(formLink('/forms/offer.booking.cancel?record=9')).toEqual({ form: 'offer.booking.cancel', record: '9' });
    expect(formLink('/forms/notifications.settings')).toEqual({ form: 'notifications.settings', record: undefined });
    // L'ancien chemin, des liens déjà envoyés (décision web 2026-12-19-routes-forms-et-pages).
    expect(formLink('/profile/offer.booking.cancel?record=9')).toEqual({ form: 'offer.booking.cancel', record: '9' });
    expect(formLink('/profile/notifications.settings')).toEqual({ form: 'notifications.settings', record: undefined });
  });

  it("ne reconnaît pas les autres liens", () => {
    expect(formLink('/offers/5/calendar')).toBeNull();
    expect(formLink('/profile/lists/addresses')).toBeNull();
    expect(formLink('/lists/addresses')).toBeNull();
    expect(formLink('/profile')).toBeNull();
  });
});
