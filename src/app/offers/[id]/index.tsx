// Route `/offers/[id]` : la fiche d'une offre, pour un visiteur comme pour un
// membre (décision 2026-11-18-fiche-offre). L'écran vit dans la feature offer.
import { useLocalSearchParams } from 'expo-router';

import { OfferDetailScreen } from '@/features/offer/screens/OfferDetailScreen';

export default function OfferDetailRoute() {
  // `from` : la zone de mise en avant de l'accueil d'où elle est ouverte (décision web 2026-12-20-statistiques-zones-mises-en-avant).
  const { id, from } = useLocalSearchParams<{ id: string; from?: string }>();

  // Toute zone servie : le serveur ignore celles qu'il ne connaît pas (décision web 2026-12-20-clics-carrousel-region).
  return <OfferDetailScreen id={String(id)} from={typeof from === 'string' && /^[a-z_]+$/.test(from) ? from : undefined} />;
}
