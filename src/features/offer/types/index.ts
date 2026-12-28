import type { OpensIn } from '@/features/form/components/FormSheet';
import type { ListItem, ListItemAction, ListItemDelete, ListItemFavorite } from '@/features/list/types';
import type { SeenTarget } from '@/shared/seen/SeenTracker';

/**
 * La fiche d'une offre, décrite par l'API (`GET /api/v1/offers/{id}`, décision
 * 2026-11-18-fiche-offre) : l'app l'affiche sans connaître le domaine.
 */
export type OfferDetail = {
  id: string;
  title: string;
  /** Le titre composé (« Location meublée · Studio · Douala »), sous le titre (décision 2026-11-22-fiche-titres-centres) ; `null` (ou absent) : aucun. */
  composed_title?: string | null;
  /** Prix formaté et son libellé (« Loyer mensuel ») ; `null` sans prix. */
  price: { label: string; value: string } | null;
  /** La ville ; jamais la rue. */
  location: string | null;
  /** Indications sur l'adresse écrites par le propriétaire (décision 2026-11-19-description-adresse-offre) ; `null` (ou absent) : aucune. */
  /** Indication propre à l'offre sur son adresse (décision 2026-11-19-contrat-adresse-offre-table). */
  /** Adresse complète en une ligne, rue comprise (décision 2026-11-19-fiche-localisation). */
  address?: string | null;
  indication?: string | null;
  photos: string[];
  /** Les mêmes photos en grand, pour la galerie plein écran (décision 2026-11-25-galerie-plein-ecran) ; absent d'une API plus ancienne. */
  gallery?: string[];
  description: string | null;
  /** Caractéristiques lisibles, dans l'ordre. */
  facts: { label: string; value: string }[];
  /** Règles du logement renseignées (décision 2026-11-19-contrat-regles-informations). */
  rules?: { label: string; value: string }[];
  /** Blocs d'informations, dans l'ordre : titre et description (décision 2026-11-19-contrat-offer-informations). */
  informations?: { id: string; title: string; description: string }[];
  /** Sections repliables, complètes, dans l'ordre et l'ouverture servis par Laravel (décisions 2026-11-19-sections-fiche-laravel et 2026-11-19-sections-construites-laravel). */
  sections?: OfferSection[];
  published_at: string | null;
  /** La date de publication formatée par le serveur (« 18 novembre 2026 », décision 2026-11-25-dates-formatees-serveur). */
  published_on?: string | null;
  /** Statut, servi au seul propriétaire. */
  /** Pour le propriétaire : son statut, en pastille sur la photo (décision 2026-11-21-statut-a-la-place-du-coeur). */
  status: { value: string; label: string; tone: string } | null;
  /** Cœur de favori d'un membre connecté ; `null` : pas de cœur (visiteur, sa propre offre). */
  favorite?: ListItemFavorite | null;
  /** Les avis ; `null` pour une offre non publiée (décision 2026-11-19-contrat-avis-offres). */
  reviews: OfferReviews | null;
  /**
   * Bouton de la barre fixe (décision 2026-11-19-contrat-reservations) : « Réserver »
   * (séjour) ou « Demander une visite », et le formulaire à ouvrir avec l'offre ;
   * `null` (ou absent) : pas de bouton (sa propre offre).
   */
  booking?: {
    type: 'stay' | 'visit';
    label: string;
    form: string;
    /** Le lien du formulaire et où l'ouvrir, décidés par le serveur (décision 2026-12-06-ouverture-servie) ; absents : la page. */
    link?: string;
    opens_in?: OpensIn;
  } | null;
  /**
   * Annonce plus disponible pour ce membre (hors période ou auteur suspendu) : le texte d'un bouton gris, inactif, à la
   * place de « Réserver » (décision web 2026-12-20-plus-disponible-dans-la-barre) ; `null` ou absent sinon.
   */
  unavailable?: string | null;
  /** Pour son auteur, à la place de la réservation : « Modifier » et le formulaire de l'offre (décision 2026-11-19-fiche-bouton-modifier). */
  edit?: { label: string; form: string; opens_in?: string | null } | null;
  /** Pour son auteur, à la place du prix : « Retirer », sa confirmation et l'envoi (décision 2026-11-22-retirer-depuis-la-fiche). */
  delete?: ListItemDelete | null;
  /**
   * Les liens discrets en bas de la fiche, comme en bas de la page d'un membre : « Signaler l'annonce » (formulaire en
   * panneau) ou « Voir mon signalement » (contrat web 2026-12-21-signaler-une-annonce) ; vide ou absent : aucun.
   */
  links?: MemberLink[];
};

/**
 * Une section de la fiche, construite par Laravel : `rows` (lignes « libellé —
 * valeur » : caractéristiques, règles), `text` (un texte et une note : la
 * localisation, un bloc d'informations), `reviews` (les avis de `reviews`). Un type
 * inconnu est ignoré.
 */
export type OfferSection = {
  key: string;
  type: 'rows' | 'text' | 'reviews' | string;
  title: string;
  open: boolean;
  /** `link` : la valeur mène à cet écran (le nom de l'annonceur vers sa page, décision web 2026-12-19-fiche-annonceur-lien-profil). */
  rows?: { label: string; value: string; link?: string | null; opens_in?: string | null }[];
  text?: string;
  note?: string | null;
  /** Un bouton sous le contenu (« Envoyer un message » dans « Éditeur », décision 2026-11-26-messages-editeur) ; absent : aucun. */
  action?: OfferSectionAction | null;
};

/** Le bouton d'une section : son libellé et le lien de l'app qu'il ouvre. */
export type OfferSectionAction = {
  label: string;
  link: string;
  /** Où l'ouvrir (décision 2026-12-06-ouverture-servie) ; absent : un formulaire en panneau. */
  opens_in?: OpensIn;
  /** Avec `filter` : une liste servie, ses filtres déjà choisis (les messages de sa propre annonce, décision web
   *  2026-12-19-fiche-annonceur-sans-restriction) ; `link` reste pour une app plus ancienne. */
  list?: string | null;
  filter?: Record<string, string> | null;
};

/** Un avis : prénom de l'auteur, note de 1 à 5, commentaire, date. */
export type OfferReview = {
  id: string;
  author: string;
  /** Sa photo, s'il la montre ; absente ou `null` : l'icône d'une personne (décision web 2026-12-20-avis-avatar). */
  author_photo?: string | null;
  /** Son pays, sa région et sa ville (« Littoral, Cameroun »), s'il l'autorise ; absent ou `null` sinon (décision 2026-11-27-confidentialite). */
  author_location?: string | null;
  rating: number;
  comment: string;
  created_at: string | null;
  /** La date formatée par le serveur (« 18 nov. 2026 »), la même que dans la liste des avis (décision 2026-11-25-dates-formatees-serveur). */
  date?: string | null;
};

/** Le bloc « Avis » de la fiche. */
export type OfferReviews = {
  /** Note moyenne au dixième ; `null` sans avis. */
  average: number | null;
  count: number;
  /** Les 5 derniers, du plus récent au plus ancien. */
  latest: OfferReview[];
  /** Son avis, s'il en a donné un. */
  mine: { rating: number; comment: string } | null;
  /** Peut-il donner un avis (connecté, offre d'un autre) ? */
  can_review: boolean;
  /** Écrire ou modifier son avis : le formulaire et où l'ouvrir (décision 2026-12-06-ouverture-servie) ; absent : en panneau. */
  write?: { link: string; opens_in?: OpensIn } | null;
  /** Retirer son avis : libellé, confirmation et envoi ; `null` sans avis. */
  delete: ListItemDelete | null;
  /** Le texte du bouton vers tous les avis, au singulier pour un seul (décision web 2026-12-29-voir-l-avis) ; `null` sans avis. */
  all_label: string | null;
  /**
   * « Voir tous les avis » ouvre ce panneau, titré `title` (décision 2026-12-02-avis-en-panneau-servi) ; absent, ou un
   * panneau que l'app ne connaît pas : la page des avis.
   */
  all_panel?: { name: string; title: string } | null;
};

export type OfferDetailResponse = { data: OfferDetail };

/** Un jour du calendrier d'une offre (décision 2026-11-19-contrat-calendrier-offre). */
/** `dots` : plusieurs points sous le jour (calendrier de toutes ses offres, décision 2026-12-02-calendrier-quatre-points). */
export type OfferCalendarDay = { date: string; day: number; state: string; dot: string | null; dots?: string[] };

/** Un mois du calendrier d'une offre, décrit par l'API. */
export type OfferCalendarMonth = {
  /** Titre de la barre du haut : le titre de l'offre (décision 2026-12-02-calendrier-offre-titre). */
  title: string;
  /** Son alignement ; absent : centré. */
  title_align?: 'left' | 'center';
  /** Sous le titre de la barre, petit et gris : le titre composé (décision 2026-12-08-calendrier-titre-compose-dans-la-barre) ; absent : rien. */
  subtitle?: string | null;
  /** Titre du contenu : le titre saisi de l'offre (« Studio photos ») ; `null` : aucun (toutes ses offres, décision 2026-12-02-calendrier-sans-titre). */
  heading: string | null;
  /** Le titre composé (« Location meublée · Studio · Douala »), sous le titre (décision 2026-11-22-calendrier-titre-compose) ; `null` (ou absent) : aucun. */
  composed_title?: string | null;
  /** Son adresse, sous le titre ; `null` sans adresse. */
  address: string | null;
  /** Les indications de l'adresse, dessous (« Portail vert, 2e étage ») ; `null` sans. */
  indication: string | null;
  month: string;
  label: string;
  previous: string | null;
  next: string | null;
  weekdays: string[];
  offset: number;
  days: OfferCalendarDay[];
  legend: { kind: 'day' | 'dot' | string; tone: string; label: string }[];
};

/**
 * Une demande dans le panneau d'un jour, en carte de notification (décision
 * 2026-11-20-calendrier-cartes) : qui demande, la pastille, le texte, le message,
 * le total, et Accepter / Refuser.
 */

/** Le panneau d'un jour : ses demandes en cartes, « Bloquer » ou « Débloquer », ou une note. */
export type OfferCalendarDayPanel = {
  title: string;
  /** Ses demandes, en cartes de « Demandes reçues » (décision 2026-11-22-calendrier-carte-demandes-recues). */
  items: ListItem[];
  /**
   * Toutes ses offres : une ligne par offre concernée ce jour-là, à la place des demandes (décision
   * 2026-12-02-calendrier-offres-du-jour) ; absent : les demandes en cartes.
   */
  offers?: OfferCalendarDayOffer[];
  /**
   * Les demandes du jour en lignes d'agenda, à la place des cartes (décision 2026-12-02-calendrier-lignes-agenda) ;
   * absent : les cartes.
   */
  entries?: OfferCalendarEntry[];
  empty: string;
  action: ListItemAction | null;
  note: string | null;
};

/** Une demande dans l'agenda d'un jour : le nom, le type et les dates, le statut ; la ligne ouvre la page de la demande. */
export type OfferCalendarEntry = { id: string; title: string; subtitle: string | null; status: { label: string; tone: string } | null; link: string | null; opens_in?: string | null };

/** Une offre un jour donné : sa photo, son titre, son titre composé, ses pastilles ; le lien de son calendrier sur ce jour. */
export type OfferCalendarDayOffer = { id: string; title: string; subtitle: string | null; image: string | null; link: string; opens_in?: string | null; tags: { label: string; tone: string }[] };

/** La page publique d'un membre (décision 2026-11-19-page-membre) : jamais ses coordonnées. */
export type MemberProfile = {
  /** Titre de la barre du haut (« Profil »). */
  title: string;
  name: string;
  initials: string;
  photo: string | null;
  /** « Membre depuis mars 2026 ». */
  since: string;
  description: string | null;
  /** `list` + `filter` (ou `link`) et `opens_in` : la valeur mène à ses avis (« Note comme client », décision web
   *  2026-12-19-profil-notes-vers-les-avis). */
  facts: { label: string; value: string; link?: string | null; list?: string | null; filter?: Record<string, string> | null; opens_in?: string | null }[];
  /**
   * Ses biens, en carrousel comme l'accueil (décision 2026-12-07-afficher-mes-biens) : ses 10 plus récents ; `link`, la
   * liste entière, s'il en a plus. `null` (ou absent) : rien à montrer.
   */
  /** `list` + `filter` + `opens_in: sheet` : la flèche ouvre la liste entière dans un panneau (décision web
   *  2026-12-19-annonces-du-membre-en-panneau) ; sinon l'écran `link`. */
  offers?: { title: string; link: string | null; items: ListItem[]; list?: string | null; filter?: Record<string, string> | null; opens_in?: string | null } | null;
  /**
   * « Signaler » : son formulaire servi, dans un panneau (décision web 2026-12-20-signaler-un-membre) ; absent pour son
   * propre profil ou un visiteur.
   */
  report?: MemberLink | null;
  /** Les liens du bas, dans l'ordre servi : « Signaler », « Bloquer »… (contrat web 2026-12-20-bloquer-un-membre). */
  links?: MemberLink[];
};

/** Un lien servi en bas du profil d'un membre : ce qu'il ouvre et comment. */
export type MemberLink = { label: string; link?: string | null; form?: string | null; record?: string | null; opens_in?: string | null };

/** Un carrousel de l'accueil : une ville et ses offres tirées au hasard (décision 2026-11-23-accueil-carrousels-par-ville). */
/** Un carrousel de l'accueil : une région (décision 2026-11-25-region-de-l-adresse), le filtre qu'ouvre « Voir tout ». */
export type HomeCarousel = {
  title: string;
  filter: Record<string, string>;
  items: ListItem[];
  /** Où signaler ses cartes vues à l'écran (décision web 2026-12-20-vues-reelles) ; absent : rien à signaler. */
  seen?: SeenTarget | null;
};

/**
 * Le bloc « Récemment consultés » de l'accueil (décision 2026-11-27-listes-de-favoris) : son titre, l'écran de la liste
 * entière (`/wishlists/5`) et ses dernières offres, en cartes comme l'accueil.
 */
export type HomeRecent = {
  title: string;
  link: string;
  /** Comment s'ouvre `link` (contrat web 2026-12-19-ouverture-servie-partout) ; absent : en page. */
  opens_in?: string | null;
  items: ListItem[];
};

/** `GET /api/v1/home` : le bloc « À la une » (décision 2026-11-25-bloc-a-la-une), puis un carrousel par ville. */
export type HomeData = {
  featured: ListItem[];
  /** Où signaler les cartes du bloc « À la une » vues à l'écran (décision web 2026-12-20-vues-reelles). */
  featuredSeen: SeenTarget | null;
  carousels: HomeCarousel[];
};
