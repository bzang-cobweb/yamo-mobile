import { openServed, resetServedSheets, resolveServed, servedSheets, type ServedTarget } from '../served';

const mockPush = jest.fn();
const mockSetFilterValues = jest.fn();

jest.mock('expo-router', () => ({ router: { push: (...args: unknown[]) => mockPush(...args) } }));
jest.mock('@/features/list/utils/filters', () => ({ setFilterValues: (...args: unknown[]) => mockSetFilterValues(...args) }));

/**
 * L'ouvreur unique (contrat web 2026-12-19-ouverture-servie-partout) : chaque sorte de cible, de chaque façon d'ouvrir.
 */
describe('openServed', () => {
  beforeEach(() => {
    mockPush.mockClear();
    mockSetFilterValues.mockClear();
    resetServedSheets();
  });

  const kinds: { name: string; target: ServedTarget; page: unknown; sheetKind: string }[] = [
    { name: 'un formulaire', target: { link: '/forms/offer.edit?record=3' }, page: { pathname: '/forms/page/[form]', params: { form: 'offer.edit', record: '3' } }, sheetKind: 'form' },
    { name: 'une liste servie', target: { list: 'offer.reviews', filter: { offer: '3' } }, page: { pathname: '/lists/[list]', params: { list: 'offer.reviews' } }, sheetKind: 'list' },
    { name: 'une page servie', target: { link: '/pages/partner' }, page: { pathname: '/pages/[page]', params: { page: 'partner' } }, sheetKind: 'page' },
    { name: 'un profil', target: { link: '/members/7' }, page: { pathname: '/members/[id]', params: { id: '7' } }, sheetKind: 'member' },
  ];

  it.each(kinds)('$name en page', ({ target, page }) => {
    expect(openServed({ ...target, opens_in: 'page' })).toBe(true);
    expect(mockPush).toHaveBeenLastCalledWith(page);
    expect(servedSheets()).toEqual([]);
  });

  it.each(kinds)('$name en panneau, dans l’hôte de la racine', ({ target, sheetKind }) => {
    expect(openServed({ ...target, opens_in: 'sheet' })).toBe(true);
    expect(mockPush).not.toHaveBeenCalled();
    expect(servedSheets().map((sheet) => sheet.target.kind)).toEqual([sheetKind]);
  });

  it.each(kinds)('$name en panneau, dans celui de l’écran s’il sait l’ouvrir', ({ target, sheetKind }) => {
    const sheet = jest.fn(() => true);
    openServed({ ...target, opens_in: 'sheet' }, { sheet });
    expect(sheet).toHaveBeenCalledWith(expect.objectContaining({ kind: sheetKind }));
    expect(servedSheets()).toEqual([]);
  });

  it('un formulaire en modale, et par défaut', () => {
    openServed({ form: 'offer.edit', record: '3', opens_in: 'modal' });
    expect(mockPush).toHaveBeenLastCalledWith({ pathname: '/forms/[form]', params: { form: 'offer.edit', record: '3' } });
    openServed({ form: 'offer.edit', record: '3' });
    expect(mockPush).toHaveBeenLastCalledWith({ pathname: '/forms/[form]', params: { form: 'offer.edit', record: '3' } });
  });

  it('sans indication, la façon de cet endroit (`fallback`)', () => {
    openServed({ link: '/members/7' }, { fallback: 'sheet' });
    expect(servedSheets().map((sheet) => sheet.target.kind)).toEqual(['member']);
  });

  it('une liste servie garde ses filtres', () => {
    openServed({ list: 'offer.reviews', filter: { offer: '3' }, opens_in: 'page' });
    expect(mockSetFilterValues).toHaveBeenCalledWith('offer.reviews', { offer: '3' });
  });

  it('un écran de l’app s’ouvre toujours en page, même servi en panneau', () => {
    openServed({ link: '/offers/12', opens_in: 'sheet' });
    expect(mockPush).toHaveBeenLastCalledWith('/offers/12');
    expect(servedSheets()).toEqual([]);
  });

  it('une cible inconnue n’ouvre rien', () => {
    expect(resolveServed({ link: 'https://example.com' })).toBeNull();
    expect(openServed({ link: 'https://example.com' })).toBe(false);
    expect(mockPush).not.toHaveBeenCalled();
  });
});

describe('un profil avec son rôle (décision web 2026-12-19-panneau-membre-note-du-role)', () => {
  it('« Client » ou « Annonceur » d’une réservation : le rôle suit le profil', () => {
    expect(resolveServed({ link: '/members/36?role=client' })).toEqual({ kind: 'member', id: '36', role: 'client' });
    expect(resolveServed({ link: '/members/35?role=advertiser' })).toEqual({ kind: 'member', id: '35', role: 'advertiser' });
    expect(resolveServed({ link: '/members/35' })).toEqual({ kind: 'member', id: '35' });
  });
});
