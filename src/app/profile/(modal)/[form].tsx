// Route `/profile/[form]` : tout formulaire du profil, nommé par le menu servi par
// l'API, ou ouvert depuis une liste (`?record=` pour un item) ; l'écran vit dans
// la feature auth. Hors des onglets, dans la pile racine : il glisse par-dessus tout
// l'écran, sans menu du bas, et son bouton d'envoi est fixé à sa place (décision
// 2026-11-19-contrat-bouton-fixe-formulaires). Dans l'onglet, la barre du haut et le
// menu disparaissaient à l'ouverture et la pile, pas encore redimensionnée pendant
// l'animation, cachait le bas de l'écran (le bouton) le temps du glissement.
//
// Les autres paramètres de la route sont ceux de la demande du formulaire (`?challenge=…`) : un formulaire ouvert par
// une action sous un autre (décision 2026-11-28-actions-sous-formulaire).
import { useLocalSearchParams } from 'expo-router';

import { ProfileFormScreen } from '@/features/auth/screens/ProfileFormScreen';

export default function ProfileFormRoute() {
  const { form, record, ...rest } = useLocalSearchParams<{ form: string; record?: string } & Record<string, string | string[]>>();
  const params = Object.fromEntries(Object.entries(rest).flatMap(([key, value]) => (typeof value === 'string' ? [[key, value]] : [])));
  const hasParams = Object.keys(params).length > 0;

  // Un autre formulaire, ou un autre enregistrement, repart de zéro (définition, étape du code).
  return <ProfileFormScreen key={`${form}:${record ?? ''}:${JSON.stringify(params)}`} form={form} record={record || undefined} params={hasParams ? params : undefined} />;
}
