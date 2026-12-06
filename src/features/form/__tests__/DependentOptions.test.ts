import type { FormFieldDefinition } from '../types';
import { dependentOptions } from '../utils/values';

jest.mock('@/shared/config', () => ({ API_URL: 'http://api.test' }));

const status: FormFieldDefinition = {
  name: 'status',
  type: 'select',
  label: 'Statut',
  placeholder: null,
  help: null,
  required: false,
  default: null,
  depends_on: 'type',
  options: [
    { value: 'accepted', label: 'Acceptée', parent: 'booking' },
    { value: 'refused', label: 'Refusée', parent: 'booking' },
    { value: 'partner_published', label: 'Publié', parent: 'partner' },
  ],
};

describe('dependentOptions (décision 2026-11-26-filtre-type-en-puces)', () => {
  it('un parent choisi : ses options', () => {
    expect(dependentOptions(status, { type: 'booking' }).map((option) => option.value)).toEqual(['accepted', 'refused']);
  });

  it('un parent en puces : les options de chaque valeur choisie', () => {
    expect(dependentOptions(status, { type: ['partner'] }).map((option) => option.value)).toEqual(['partner_published']);
    expect(dependentOptions(status, { type: ['booking', 'partner'] }).map((option) => option.value)).toEqual(['accepted', 'refused', 'partner_published']);
  });

  it('rien de choisi : aucune option ; des puces sans rien de coché : toutes (décision 2026-12-06-filtres-comme-le-formulaire)', () => {
    expect(dependentOptions(status, {})).toEqual([]);
    expect(dependentOptions(status, { type: '' })).toEqual([]);
    expect(dependentOptions(status, { type: [] })).toEqual(status.options);
  });

  it('une option à plusieurs parents appartient à chacun (décision 2026-12-06-vente-arbitrages-audit)', () => {
    const rentalType: FormFieldDefinition = {
      ...status,
      name: 'rental_type',
      depends_on: 'property_type',
      options: [
        { value: 'long_term', label: 'Longue durée', parent: 'house', parents: ['house', 'land'] },
        { value: 'furnished', label: 'Meublée', parent: 'house', parents: ['house'] },
      ],
    };

    expect(dependentOptions(rentalType, { property_type: 'land' }).map((option) => option.value)).toEqual(['long_term']);
    expect(dependentOptions(rentalType, { property_type: 'house' }).map((option) => option.value)).toEqual(['long_term', 'furnished']);
  });
});
