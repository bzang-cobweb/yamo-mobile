import type { ServedBarAction } from '@/shared/components/BarAction';
import type { FormFieldDefinition, FormSubmit } from '@/features/form/types';
import type { ReviewReplyData } from '@/shared/components/ReviewReply';
import type { Views } from '@/shared/components/ViewsCount';
import type { SeenTarget } from '@/shared/seen/SeenTracker';

/**
 * Retrait d'un item : libellé du bouton, question de confirmation, et envoi
 * décrit comme celui d'un formulaire (méthode, point d'API, suite).
 */
export type ListItemDelete = Omit<FormSubmit, 'label'> & {
  label: string;
  confirm: string;
  /** Une croix sur la photo, qui retire aussitôt, sans confirmation (« Récemment consultés », décision 2026-11-27-listes-de-favoris). */
  on_image?: boolean;
  /** Avec `on_image` : la croix demande d'abord la confirmation (retirer une offre d'un pack, décision web 2026-12-14-mes-packs). */
  confirm_on_image?: boolean;
  /** Un formulaire servi, ouvert dans un panneau à la place de la confirmation (« Retirer du pack », décision web
   *  2026-12-15-retirer-du-pack-formulaire) ; absent : la confirmation. */
  form?: { form: string; record: string };
};

/**
 * Cœur de favori : état ; `remove`, l'envoi du cœur plein (décision 2026-12-01-coeur-retrait-servi) ; `list` et
 * `filter`, la liste que le cœur vide ouvre dans un panneau et ses filtres déjà choisis (« Enregistrer dans une liste »,
 * décision 2026-12-01-panneau-favoris-servi).
 */
export type ListItemFavorite = { active: boolean; remove: Omit<FormSubmit, 'label'>; list: string; filter: Record<string, string> };

/**
 * Un onglet de la barre fixe en bas d'une liste (décision 2026-12-02-barre-mes-offres) : son libellé, son icône, et ce
 * qu'il montre, une liste servie (`list`) ou un écran de l'app nommé (`screen`), avec ses filtres déjà choisis.
 */
export type ListSectionTab = {
  key: string;
  label: string;
  icon: { ios: string; android: string };
  list?: string;
  screen?: string;
  /** Pour un écran qui lit ses données à une adresse servie (le calendrier de « Mes offres », décision 2026-12-02-calendrier-mes-offres). */
  endpoint?: string;
  filter: Record<string, string>;
  /** Du non lu là-bas : un point sur l'icône (décision 2026-12-02-pastille-barre-mes-offres) ; absent : aucun. */
  dot?: boolean;
};

/** Le bouton de la barre fixe en bas d'une liste. */
/** `opens_in` `sheet` : son formulaire dans un panneau, pas une page (« Ajouter des offres », décision web 2026-12-15-selecteur-dans-le-panneau). */
export type ListFooter = { label: string; form: string | null; link: string | null; record?: string; opens_in?: 'sheet' | 'page' | 'modal' | null };

/**
 * Un bouton sur la carte (décision 2026-11-19-contrat-reservations-logements-profil) :
 * il envoie `submission` (après `confirm`, s'il y en a une) ou ouvre le formulaire `form`.
 */
export type ListItemAction = {
  label: string;
  style: 'primary' | 'destructive' | 'default' | string;
  confirm: string | null;
  submission: Omit<FormSubmit, 'label'> | null;
  form: { form: string; record: string } | null;
  /** Écran de l'app à ouvrir (« /offers/12/calendar ») ; `null` (ou absent) : aucun. */
  link?: string | null;
  /** Avec `filter` : les filtres déjà choisis de l'écran `link`, rangés sous `list` (décision 2026-11-21-lien-notifications). */
  list?: string | null;
  filter?: Record<string, string>;
  /** Un panneau de l'app, par-dessus la liste, titré du libellé : son nom (`partner.statistics`) et l'enregistrement montré (décision 2026-11-27-action-panneau). */
  panel?: { name: string; record: string } | null;
  /** Avec `panel` : sous son titre, le sous-titre du panneau (le titre de l'annonce d'un avis, décision web
   *  2026-12-18-avis-cartes-sous-titre-du-panneau) ; absent : aucun. */
  subtitle?: string | null;
  /**
   * Avec `form` : `sheet`, le formulaire s'ouvre dans un panneau à la hauteur qu'il sert, par-dessus l'écran (les boutons
   * des cartes du calendrier, décision 2026-12-07-calendrier-boutons-en-panneau) ; sinon, sa page.
   */
  opens_in?: 'sheet' | 'page' | string | null;
  /** Une icône servie : l'action est cette icône seule (rouge si `destructive`, son libellé pour l'accessibilité), plus un
   *  bouton bordé (décision web 2026-12-13-annuler-invitation-sur-la-carte). */
  icon?: { ios: string; android: string } | null;
};

/** Un compteur sur la carte (« 2 demandes en attente ») qui ouvre `list` (ou l'écran `link`) avec ces filtres. */
export type ListItemCounter = {
  label: string;
  /** La liste ouverte, ou le nom des filtres de l'écran `link`. */
  list: string;
  filter: Record<string, string>;
  /** Un écran de l'app à ouvrir à la place de la liste (« /notifications ») ; absent : la liste. */
  link?: string | null;
  /** Sa couleur (`warning`, `success`…) : une pastille sous le titre ; absent : en bas de la carte (décision 2026-11-21-pastille-demandes-en-attente). */
  tone?: string | null;
  /** Avec un ton, en bas de la carte avec les autres compteurs plutôt que sur la photo : le statut y reste (décision 2026-12-02-demandes-en-bas-de-carte). */
  at_bottom?: boolean;
};

/** Un item d'une liste : titre, sous-titre, photo, note, phrase mise en avant, message cité, formulaire d'édition, retrait. */
export type ListItem = {
  id: string;
  title: string;
  subtitle: string | null;
  /** Une ligne à part sous le sous-titre (le type de demande et les dates d'une réservation, décision 2026-11-22-reservations-ligne-dates) ; absente : aucune. */
  detail?: string | null;
  /** Les vues : un œil suivi du nombre (décision 2026-11-25-vues-oeil) ; absent : rien. */
  views?: Views | null;
  /** Les membres qui l'ont gardée dans une liste : un cœur et le nombre, à côté des vues (décision 2026-12-02-mes-offres-avis-favoris). */
  saves?: Views | null;
  /** Les clics sur son lien, une main et le nombre (décision 2026-12-03-mes-partenaires-clics). */
  clicks?: Views | null;
  /** Un œil « Voir » à droite des étoiles, qui ouvre cet écran (la fiche de l'offre, « Mes réservations », décision 2026-11-27-reservations-oeil-voir). */
  view_link?: string | null;
  /** Les étoiles ouvrent ce panneau, titré `label` (les avis de l'offre, décision 2026-11-27-reservations-oeil-voir). */
  rating_panel?: { label: string; panel: { name: string; record: string } } | null;
  /** Une date ISO 8601 sous le message, à droite, dite en temps relatif (décision 2026-11-22-demandes-date-derniere-notification) ; absente : aucune. */
  date?: string | null;
  /** Cette date dite en temps relatif par le serveur (« il y a 5 min », « hier à 10:30 », décision 2026-11-25-dates-formatees-serveur). */
  date_text?: string | null;
  /** Le nombre de notifications non lues, en pastille à droite du message (décision 2026-11-22-demandes-pastille-nombre-message) ; absent : aucune. */
  unread_count?: number;
  /** Photo (URL), affichée au-dessus du titre ; `null` : aucune. */
  image: string | null;
  /** Note moyenne (1 à 5) et nombre de notes ; `null` : aucune (décision 2026-11-19-contrat-avis-offres). */
  /** `show_count` : la note et le nombre d'avis après les étoiles, « 4,8 (12) » (décision 2026-12-02-mes-offres-avis-favoris). */
  /** `single_star` : une seule étoile au lieu de cinq, comme les autres pastilles (« Mon espace », décision 2026-12-04-note-une-etoile). */
  /** `show_value` : dans un avis, la note en chiffre après les étoiles, « (4,5) » (décision web 2026-12-19-avis-note-toujours). */
  /** `count_text` : le nombre abrégé par le serveur, « 1,2 K » (décision web 2026-12-29-nombres-en-k) ; absent : `count`. */
  rating: { average: number; count: number; count_text?: string; show_count?: boolean; single_star?: boolean; show_value?: boolean } | null;
  /** Phrase mise en avant, en gras sur sa ligne ; `null` : aucune. */
  highlight: string | null;
  /** Dans une carte d'avis, une ligne grise sous le titre de l'offre : le titre saisi sous le titre composé (décision web 2026-12-10-avis-titre-compose). */
  line?: string | null;
  /** Message cité sous le sous-titre (celui d'un membre avec sa demande) ; `null` (ou absent) : aucun. */
  quote?: string | null;
  /** La citation en entier plutôt que sur une ligne (les avis, décision web 2026-12-29-avis-en-entier) ; absent : une ligne. */
  quote_full?: boolean;
  /** La réponse à l'avis cité, dessous, en entier (contrat web 2026-12-29-repondre-publiquement-a-un-avis) ; absent : aucune. */
  reply?: ReviewReplyData | null;
  /** Une icône à droite d'un avis (« Signaler », décision web 2027-01-01-drapeau-par-texte) ; absent : aucune. */
  quote_action?: ListItemAction | null;
  /**
   * Cœur de favori sur la photo (décision 2026-11-19-contrat-vedette-favoris) : plein si
   * `active` ; PUT sur `endpoint` ajoute, DELETE retire ; `null` (ou absent) : pas de cœur.
   */
  favorite?: ListItemFavorite | null;
  /** L'action du toucher de la carte, au lieu de `edit` ou `link` (décision 2026-12-01-panneau-favoris-servi) ; absent : aucune. */
  tap?: ListItemAction | null;
  /** Écran de l'app ouvert en touchant l'item (« /offers/12 ») ; `null` (ou absent) : aucun. */
  link?: string | null;
  /** L'écran ouvert en touchant le titre seul (« /members/3 ») : le titre s'affiche en lien (décision 2026-11-21-demandes-lien-membre) ; absent : non. */
  title_link?: string | null;
  /** Comment s'ouvrent `title_link`, `subtitle_link` et `view_link` (contrat web 2026-12-19-ouverture-servie-partout) ; absent : en page. */
  link_opens_in?: string | null;
  /** Le sous-titre en lien vers son propre écran (le titre saisi d'une offre, « /offers/12 »), le reste de la carte gardant le sien (décision 2026-11-22-reservations-lien-offre). */
  subtitle_link?: string | null;
  /** `contain` : l'image en entier, au centre (un logo, décision 2026-11-24-mes-partenaires-logo-entier) ; absent : remplie. */
  image_fit?: 'contain' | null;
  /** L'image en petit à gauche du texte (`side`, « Mes partenaires », décision 2026-11-24-mes-partenaires-comme-partenaires) ; sinon au-dessus. */
  /** `avatar` : une personne, sa photo ronde à gauche, sinon ses `initials` (décision 2026-12-05-membres-initiales). */
  /**
   * `avatar_inline` : une personne en petit, sa photo ronde (ou ses initiales) devant son nom, la date sous son nom, le
   * reste dessous (une carte de « Messages », décision 2026-12-09-cartes-messages-avatar).
   */
  image_layout?: 'side' | 'avatar' | 'avatar_inline' | null;
  initials?: string | null;
  /**
   * `review` : disposé comme un avis de la fiche d'une offre (décision 2026-11-25-liste-avis-generique) : le titre, puis
   * les étoiles et la ligne à part séparées par un point, puis le sous-titre.
   */
  layout?: 'review' | null;
  /** Un avis dans une carte, avec son cadre (« Vos avis », « Avis sur vous », décision web 2026-12-10-avis-en-cartes) ; absent : un trait entre les avis. */
  framed?: boolean;
  /** Le sous-titre coupé à ce nombre de lignes, la suite en « … » (décision 2026-11-24-mes-partenaires-cartes) ; absent : entier. */
  subtitle_lines?: number | null;
  /** Toucher l'item ouvre ce formulaire, lié à l'enregistrement `record`, là où le serveur le dit (`opens_in`, contrat web
   *  2026-12-19-ouverture-servie-partout) ; sans indication, en modale. */
  edit: { form: string; record: string; opens_in?: string | null } | null;
  /** Comment s'ouvre `link` (une page servie, une liste, un profil) ; sans indication, en page. */
  opens_in?: string | null;
  /** Boutons de la carte ; vide ou absent : aucun. */
  actions?: ListItemAction[];
  /** Pastille de couleur (un statut) ; `null` (ou absent) : aucune (décision 2026-11-19-contrat-reservations-logements-profil). */
  /** `on_image` : sur la photo, à la place du cœur (décision 2026-11-21-statut-a-la-place-du-coeur). */
  /**
   * Le statut ; `position: 'right'` : à droite du titre et du sous-titre, centré en hauteur, plutôt que sur sa ligne
   * au-dessus du titre (les cartes du calendrier, décision 2026-12-07-calendrier-statut-a-droite).
   */
  tag?: { label: string; tone: 'warning' | 'success' | 'danger' | 'neutral' | string; on_image?: boolean; position?: 'right' | 'left' | 'top_right' | 'bottom' | 'above' | string } | null;
  /** Un texte avant le statut, sur sa ligne, en gras (« Demande de séjour », décision 2026-12-08-cartes-type-avant-statut) ; absent : rien. */
  tag_text?: string | null;
  /** Une deuxième pastille, à côté du statut : l'affichage (décision 2026-12-05-deux-pastilles). */
  second_tag?: { label: string; tone: string } | null;
  // Une carte mise en avant : sa bordure et un fond léger du ton donné (`success`, …), décision 2026-12-14-carte-mise-en-avant.
  emphasis?: string | null;
  /** Compteur de la carte ; `null` (ou absent) : aucun. */
  counter?: ListItemCounter | null;
  /** Ses compteurs, dans l'ordre (le premier est `counter`) ; vide ou absent : `counter` seul (décision 2026-11-21-compteur-non-lues). */
  counters?: ListItemCounter[];
  delete: ListItemDelete | null;
};

/**
 * Une liste décrite par l'API (`GET /api/v1/lists/{name}`), que l'app affiche
 * sans la connaître d'avance (décision 2026-11-18-adresses-liste-generique).
 */
/** Un intitulé servi : titre, sous-titre (une ligne chacun), note, pastille ; centré ou non. */
export type ListHeading = { title: string | null; subtitle: string | null; note?: string | null; title_style?: 'title' | null; align?: 'center' | null; tag?: { label: string; tone: string } | null };

export type ListDefinition = {
  name: string;
  title: string;
  /** Sous le titre, dans la barre (le prix par mois d'un pack, décision web 2026-12-14-pack-sous-titre-barre) ; absent : aucun. */
  subtitle?: string | null;
  /**
   * Intitulé sous les filtres, en tête des items : un titre et, dessous, un sous-titre (le logement des « Demandes »
   * et sa ligne du type, décisions 2026-11-21-demandes-titre-sous-filtres et 2026-11-21-demandes-d-une-offre) ; absent : aucun.
   */
  /** `note` : à part, comme la note d'un formulaire (la fin d'affichage d'un abonnement, décision 2026-12-04-note-en-tete-liste). */
  /** `title_style` `title` : le titre en grand, comme celui d'une page ; `align` `center` : l'en-tête centré (les informations
   *  d'un pack, décision web 2026-12-14-mes-packs). */
  /** `tag` : une pastille en dernier, sous ses textes (le statut d'un pack, décision web 2026-12-14-pastille-statut-pack). */
  heading?: ListHeading | null;
  /** Au-dessus de la recherche, ce dont parle la liste, même vide (les informations d'un pack, décision web 2026-12-15-page-pack-infos-en-tete). */
  intro?: ListHeading | null;
  /** Texte affiché quand la liste est vide. */
  empty: string | null;
  /** Bouton de création : libellé et formulaire ouvert ; `null` pour une liste en lecture seule. */
  /** `record` : son formulaire lié à cet enregistrement, ouvert en panneau ; `icon` avant le libellé (« Inviter un membre »,
   *  décision web 2026-12-14-inviter-sous-la-recherche). */
  create: { label: string; form: string; record?: string | null; icon?: { ios: string; android: string } | null; opens_in?: string | null } | null;
  /** À la place du lien de création, sous la recherche : un lien qui ouvre un écran de l'app (« 1 invitation en attente »,
   * décision 2026-12-05-lien-sous-la-recherche) ; absent : aucun. */
  /** `list` et `filter` : une liste ouverte avec ses filtres déjà choisis (les invitations d'un partenaire, décision web
   *  2026-12-13-membres-invitations-en-attente). */
  /** `opens_in: 'sheet'` avec `list` : la liste dans un panneau par-dessus, comme le menu ⋮ (décision web 2026-12-17-invitations-en-panneau). */
  /** Sous « Filtres », dans leur panneau : le titre d'une liste privée (« Mes réservations », décision web
   *  2026-12-18-filtres-sous-titre-liste) ; absent : rien. */
  filters_subtitle?: string | null;
  top_link?: { label: string; link: string; icon?: { ios: string; android: string } | null; count?: number; list?: string | null; filter?: Record<string, string> | null; opens_in?: 'sheet' | 'page' | null } | null;
  /**
   * Bouton de la barre fixe en bas : un formulaire à ouvrir (lié à `record`, s'il y en a un), ou un écran de l'app
   * (`/`) ; `null` (ou absent) : aucun.
   */
  footer?: ListFooter | null;
  /** Les actions des cartes dans un menu déroulant « Actions » (décision 2026-11-21-actions-en-menu) ; absent : non. */
  menu?: boolean;
  /** La barre fixe en bas : ses onglets ; absente : aucune (décision 2026-12-02-barre-mes-offres). */
  section_tabs?: ListSectionTab[];
  /** Dans un panneau : vrai, à la hauteur de ses cartes ; faux ou absent, à la hauteur maximale (décision 2026-12-01-panneau-hauteur-servie). */
  fit_content?: boolean;
  /** La croix du panneau ; `false` : aucune (décision 2026-12-01-sans-croix-servi). Absent : la croix. */
  closable?: boolean;
  /** Le nombre de cartes par ligne (« Récemment consultés » : deux, décision 2026-11-27-listes-de-favoris) ; absent : une. */
  columns?: number;
  /** Le menu ⋮ de la barre du haut (« Renommer », « Supprimer » une liste de favoris, décision 2026-11-27-listes-de-favoris) ; absent : aucun. */
  header_actions?: ListItemAction[];
  /** Une icône servie dans la barre du haut, à gauche du menu ⋮ (« + » de « Mes packs », décision web
   *  2026-12-19-mes-packs-icone-plus) ; absente : aucune. */
  bar_action?: ServedBarAction | null;
  /** Texte d'aide du champ de recherche ; `null` : liste non cherchable (décision 2026-11-18-recherche-dans-la-liste). */
  search: string | null;
  /** Filtres proposés, en champs de formulaire (`?filter[nom]=valeur`) ; vide ou absent : aucun (décision 2026-11-19-contrat-filtres-vitrine). */
  filters?: FormFieldDefinition[];
  /** Curseur de la page suivante ; `null` : plus rien après (décision 2026-11-18-contrat-liste-infinie-role-admin). */
  next_cursor: string | null;
  /** Items de cette page. */
  items: ListItem[];
  /** Où signaler les cartes vues à l'écran (décision web 2026-12-20-vues-reelles) ; absent : rien à signaler. */
  seen?: SeenTarget | null;
};

export type ListResponse = { data: ListDefinition };
