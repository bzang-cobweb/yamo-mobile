// Route `/members/[id]/offers` : tous les biens d'un membre, ouverts par la flèche du carrousel de sa page (décision
// 2026-12-07-afficher-mes-biens). L'écran est celui de toute liste servie (`offer.member`), le membre en filtre caché.
import { useLocalSearchParams } from 'expo-router';

import { PinnedFilterListScreen } from '@/features/list/screens/PinnedFilterListScreen';

/** La liste servie par l'API pour les biens d'un membre ; `member` en est le filtre caché. */
const MEMBER_OFFERS_LIST = 'offer.member';

export default function MemberOffersRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();

  return <PinnedFilterListScreen key={id} list={MEMBER_OFFERS_LIST} field="member" value={String(id)} />;
}
