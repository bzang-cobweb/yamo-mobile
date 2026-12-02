// Route `/profile/lists/[list]` : toute liste du profil, nommée par le menu servi
// par l'API ; l'écran vit dans la feature auth. Hors des onglets, comme les
// formulaires : sans menu du bas (décision 2026-11-19-contrat-reservations-logements-profil).
import { useLocalSearchParams } from 'expo-router';

import { ListSection } from '@/features/list/components/ListSection';

export default function ProfileListRoute() {
  const { list } = useLocalSearchParams<{ list: string }>();

  // La liste, et sa barre du bas si elle en sert une (décision 2026-12-02-barre-mes-offres).
  return <ListSection key={list} list={list} />;
}
