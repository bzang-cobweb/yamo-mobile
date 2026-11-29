// Route `/profile/page/[form]` : un formulaire du profil ouvert en page, poussée dans la pile principale avec sa flèche
// de retour, au lieu de la modale de `/profile/[form]` : les réglages qu'on parcourt, « Notifications » et
// « Préférences », que le menu servi marque `page` (décision 2026-11-29-notifications-et-preferences-en-page).
import { useLocalSearchParams } from 'expo-router';

import { ProfileFormScreen } from '@/features/auth/screens/ProfileFormScreen';

export default function ProfileFormPageRoute() {
  const { form } = useLocalSearchParams<{ form: string }>();

  return <ProfileFormScreen key={form} form={form} page />;
}
