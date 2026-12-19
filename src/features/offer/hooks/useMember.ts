import { useQuery } from '@tanstack/react-query';

import { useI18n } from '@/shared/i18n/I18nContext';
import type { MemberRole } from '@/shared/navigation/served';

import { offerService } from '../services/OfferService';

/** La page publique d'un membre (décision 2026-11-19-page-membre) ; `panel` : celle de son panneau, servie plus courte. */
export function useMember(id: string, panel = false, role?: MemberRole) {
  const { locale } = useI18n();

  return useQuery({ queryKey: ['member', id, locale, panel, role ?? null], queryFn: () => (role ? offerService.member(id, panel, role) : offerService.member(id, panel)) });
}
