import { MaxContentWidth, Spacing } from '@/shared/theme/theme';

/**
 * Marges et largeur du contenu d'un écran du profil, et d'un formulaire en panneau. À part de l'écran : un formulaire
 * ouvert depuis un formulaire (« Signaler » sous un avis) fait se charger les deux fichiers l'un par l'autre, et la
 * constante manquait au premier.
 */
export const profileContentStyle = {
  width: '100%',
  maxWidth: MaxContentWidth / 2,
  alignSelf: 'center',
  padding: Spacing.four,
} as const;
