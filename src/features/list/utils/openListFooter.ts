import { router } from 'expo-router';

import { openAuthSheet } from '@/features/auth/components/AuthSheet';
import { openServed, type OpenServedOptions } from '@/shared/navigation/served';

import { ITEM_LINK, LIST_LINK } from '../services/ListService';

/**
 * Le bouton de la barre fixe en bas d'une liste, décrit par l'API (`footer`) : son formulaire, ou un écran de l'app
 * — l'accueil `/`, la recherche `/search`, la connexion `/sign-in` (son panneau) (« Devenir partenaire » pour un visiteur,
 * décision 2026-11-24-devenir-partenaire), une fiche, une liste servie (`/lists/…`) ; jamais une adresse externe. Le même partout.
 */
export function openListFooter(footer: { form: string | null; link: string | null; record?: string; opens_in?: string | null }, options: OpenServedOptions = {}) {
  if (footer.form) {
    // Lié à un enregistrement, s'il en a un (« Créer une liste » pour une offre, décision 2026-12-01-panneau-favoris-servi),
    // là où le serveur le dit : page, modale (sans indication) ou panneau (contrat web 2026-12-19-ouverture-servie-partout).
    openServed({ form: footer.form, record: footer.record ?? null, opens_in: footer.opens_in ?? null }, options);
  } else if (footer.link === '/' || footer.link === '/search') {
    // Un onglet : l'accueil, ou la recherche des offres (décision 2026-11-23-onglet-recherche).
    router.navigate(footer.link);
  } else if (footer.link === '/sign-in') {
    // Le lien servi de la connexion ouvre son panneau (décision 2026-11-28-app-connexion-panneau).
    openAuthSheet();
  } else if (footer.link && (ITEM_LINK.test(footer.link) || LIST_LINK.test(footer.link))) {
    // Une fiche, une page servie, ou une liste servie (« Prendre un pack » en bas de « Mes packs » ouvre « Packs »), là où le
    // serveur le dit.
    openServed({ link: footer.link, opens_in: footer.opens_in ?? null }, options);
  }
}
