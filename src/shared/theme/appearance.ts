import { Appearance } from 'react-native';

/** L'apparence choisie par le membre : celle du téléphone, claire ou sombre (décision 2026-11-30-preference-apparence). */
export type AppearancePreference = 'system' | 'light' | 'dark';

/**
 * Applique l'apparence à toute l'app : `light` ou `dark` la force, `system` (ou rien : visiteur, compte d'avant) rend
 * la main au téléphone. `useColorScheme` suit, donc tous les écrans.
 */
export function applyAppearance(preference: AppearancePreference | null | undefined): void {
  Appearance.setColorScheme(preference === 'light' || preference === 'dark' ? preference : 'unspecified');
}
