// Route `/profile/page/[form]` : un formulaire du profil ouvert en page, poussée dans la pile principale avec sa flèche
// de retour, au lieu de la modale de `/profile/[form]` : les réglages qu'on parcourt, « Notifications » et
// « Préférences », que le menu servi marque `page` (décision 2026-11-29-notifications-et-preferences-en-page).
// Comme la modale, `?record=` (un enregistrement) et les autres paramètres de la demande : les formules d'un partenaire
// et leur confirmation, en page (décision web 2026-12-17-abonnement-partenaire-toujours-en-page).
import { useLocalSearchParams } from 'expo-router';

import { ProfileFormScreen } from '@/features/auth/screens/ProfileFormScreen';

export default function ProfileFormPageRoute() {
  const { form, record, ...rest } = useLocalSearchParams<{ form: string; record?: string } & Record<string, string | string[]>>();
  const params = Object.fromEntries(Object.entries(rest).flatMap(([key, value]) => (typeof value === 'string' ? [[key, value]] : [])));
  const hasParams = Object.keys(params).length > 0;

  return <ProfileFormScreen key={`${form}:${record ?? ''}:${JSON.stringify(params)}`} form={form} record={record || undefined} params={hasParams ? params : undefined} page />;
}
