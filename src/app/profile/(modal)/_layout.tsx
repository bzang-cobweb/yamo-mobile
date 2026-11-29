// Groupe `profile/(modal)` : un formulaire du profil et sa page « Code de confirmation », dans une vraie modale, avec
// leur propre pile (décision 2026-11-29-app-formulaire-en-modale). Le groupe ne change pas les adresses
// (`/profile/[form]`, `/profile/code`). Le code s'ouvre dans la modale du formulaire ; la croix du code, comme le
// glissement vers le bas, ferme toute la modale ; le retour (geste, bouton d'Android) revient au formulaire.
import { Stack } from 'expo-router';

export default function ProfileModalLayout() {
  return <Stack screenOptions={{ headerShown: false }} />;
}
