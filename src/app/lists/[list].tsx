// Route `/lists/[list]` : toute liste servie, nommée par le serveur (décision 2026-12-04-chemin-lists) ; l'écran vit
// dans la feature list. Hors des onglets, comme les formulaires : sans menu du bas (décision
// 2026-11-19-contrat-reservations-logements-profil).
import { useLocalSearchParams } from 'expo-router';

import { ListSection } from '@/features/list/components/ListSection';

export default function ListRoute() {
  const { list } = useLocalSearchParams<{ list: string }>();

  // La liste, et sa barre du bas si elle en sert une (décision 2026-12-02-barre-mes-offres).
  return <ListSection key={list} list={list} />;
}
