import { Appearance } from 'react-native';

import { applyAppearance } from '../appearance';

// L'apparence choisie par le membre, appliquée à toute l'app (décision 2026-11-30-preference-apparence).
describe('applyAppearance', () => {
  beforeEach(() => {
    jest.spyOn(Appearance, 'setColorScheme').mockImplementation(() => undefined);
  });

  it('force le clair ou le sombre', () => {
    applyAppearance('light');
    expect(Appearance.setColorScheme).toHaveBeenLastCalledWith('light');
    applyAppearance('dark');
    expect(Appearance.setColorScheme).toHaveBeenLastCalledWith('dark');
  });

  it('rend la main au téléphone : « comme le téléphone », visiteur, compte sans réglage', () => {
    for (const preference of ['system', null, undefined] as const) {
      applyAppearance(preference);
      expect(Appearance.setColorScheme).toHaveBeenLastCalledWith('unspecified');
    }
  });
});
