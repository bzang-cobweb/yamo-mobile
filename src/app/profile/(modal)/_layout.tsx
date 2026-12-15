// Groupe `profile/(modal)` : un formulaire du profil et sa page « Code de confirmation », dans une vraie modale, avec
// leur propre pile (décision 2026-11-29-app-formulaire-en-modale). Le groupe ne change pas les adresses
// (`/profile/[form]`, `/profile/code`). Le code s'ouvre dans la modale du formulaire ; la croix du code, comme le
// glissement vers le bas, ferme toute la modale ; le retour (geste, bouton d'Android) revient au formulaire.
import { Stack } from 'expo-router';
import { Platform } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

export default function ProfileModalLayout() {
  const stack = <Stack screenOptions={{ headerShown: false }} />;

  // Android : la modale est une feuille (`formSheet`) qui commence sous la barre d'état ; les marges se mesurent depuis
  // elle, sinon l'en-tête du formulaire garde en haut la place de la barre d'état (comme `BottomSheet`).
  return Platform.OS === 'android' ? <SafeAreaProvider>{stack}</SafeAreaProvider> : stack;
}
