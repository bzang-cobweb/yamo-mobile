import { router, useNavigation, type NativeStackNavigationProp } from 'expo-router';

type Navigation = NativeStackNavigationProp<Record<string, object | undefined>>;

/**
 * La page dans une modale à sa propre pile (le groupe `profile/(modal)`, décision 2026-11-29-app-formulaire-en-modale) :
 * `first`, vrai pour sa première page, qui se ferme par une croix au lieu de revenir par une flèche ; `close`, qui ferme
 * toute la modale (retour dans la pile qui la présente), quelle que soit la page de la modale affichée.
 */
export function useModal(): { first: boolean; close: () => void; push: (screen: string) => void } {
  const navigation = useNavigation<Navigation>();

  // La place de la page dans la pile de la modale : `canGoBack()` compte aussi les piles parentes (la pile principale,
  // sous la modale) et dirait toujours vrai.
  const index = navigation.getState()?.index ?? 0;

  return {
    first: index === 0,
    // Une page de la même modale (`code`), dans sa pile : pas une nouvelle modale (décision
    // 2026-11-29-code-retour-et-alignement).
    push: (screen: string) => navigation.push(screen),
    close: () => {
      const parent = navigation.getParent();

      if (parent?.canGoBack()) {
        parent.goBack();

        return;
      }
      router.back();
    },
  };
}
