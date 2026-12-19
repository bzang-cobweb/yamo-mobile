// Route `/partners/[id]` : la page d'un partenaire (décision 2026-11-23-partenaires-liste-detail).
import { useLocalSearchParams } from 'expo-router';

import { PartnerDetailScreen } from '@/features/partner/screens/PartnerDetailScreen';

export default function PartnerDetailRoute() {
  // `from=home` : ouverte depuis le carrousel de l'accueil (décision web 2026-12-20-statistiques-carrousel-partenaires).
  const { id, from } = useLocalSearchParams<{ id: string; from?: string }>();

  return <PartnerDetailScreen id={String(id)} fromHome={from === 'home'} />;
}
