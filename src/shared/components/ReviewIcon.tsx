import { useTheme } from '@/shared/theme/hooks/use-theme';

import { ActionIcon, type ServedAction } from './ActionIcon';

/**
 * L'icône servie en haut à droite d'un avis ou de sa réponse (décision web 2027-01-01-drapeau-par-texte) : un drapeau gris, le
 * signaler ; dans la couleur de l'app (`style: 'primary'`), voir son signalement ; un crayon, modifier sa réponse.
 */
export function ReviewIcon({ action, testID }: { action: ServedAction; testID: string }) {
  const theme = useTheme();

  return <ActionIcon action={action} size={18} hitSlop={12} tintColor={action.style === 'primary' ? theme.primary : theme.textSecondary} style={({ pressed }) => pressed && { opacity: 0.6 }} testID={testID} />;
}
