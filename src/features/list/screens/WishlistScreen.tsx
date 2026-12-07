import { PinnedFilterListScreen } from './PinnedFilterListScreen';

/** La liste servie par l'API pour les offres d'une liste de favoris ; `wishlist` en est le filtre caché. */
export const WISHLIST_LIST = 'offer.wishlist';

/**
 * Une liste de favoris ouverte (décision 2026-11-27-listes-de-favoris) : l'écran de toute liste du profil, la liste
 * choisie en filtre caché (`wishlist`). Le titre (son nom), le menu ⋮ (« Renommer », « Supprimer ») et les deux cartes
 * par ligne de « Récemment consultés » sont servis par l'API.
 */
export function WishlistScreen({ id }: { id: string }) {
  return <PinnedFilterListScreen list={WISHLIST_LIST} field="wishlist" value={id} />;
}
