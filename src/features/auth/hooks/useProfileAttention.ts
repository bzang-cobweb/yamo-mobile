import { useQuery } from '@tanstack/react-query';

import { profileMenuService } from '../services/ProfileMenuService';
import { useAuth } from './useAuth';

/** Ce qui attend le compte dans le menu de son espace : le point de l'onglet à l'icône du logo (décision web 2026-12-09-avis-sans-conversation). */
export function useProfileAttention() {
  const { user } = useAuth();

  return useQuery({ queryKey: ['profile-attention', user?.id], queryFn: () => profileMenuService.attention(), enabled: user !== null });
}
