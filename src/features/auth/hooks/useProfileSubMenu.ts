import { useQuery } from '@tanstack/react-query';

import { ApiError } from '@/shared/api/errors';
import { useI18n } from '@/shared/i18n/I18nContext';

import { profileMenuService } from '../services/ProfileMenuService';
import { useAuth } from './useAuth';

/** Un sous-menu du profil. Rechargé quand la langue, l'e-mail ou le numéro change (libellés « Ajouter », « Changer »). */
export function useProfileSubMenu(menu: string) {
  const { locale } = useI18n();
  const { user } = useAuth();

  return useQuery({
    queryKey: ['profile-menu', menu, locale, user?.id, user?.email, user?.phone],
    queryFn: () => profileMenuService.submenu(menu),
    enabled: user !== null,
    // Une page qui n'existe plus (404, un pack supprimé) ne revient pas : pas de nouvel essai, l'écran revient en arrière
    // tout de suite (« la suppression d'un pack est lent » : trois essais espacés faisaient attendre plusieurs secondes).
    // Les autres échecs (réseau) gardent les essais par défaut.
    retry: (failures, error) => !(error instanceof ApiError && error.status === 404) && failures < 3,
  });
}
