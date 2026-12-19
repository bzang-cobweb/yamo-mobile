import type { FormFieldDefinition } from '@/features/form/types';
import type { StatusTagValue } from '@/shared/components/StatusTag';

/**
 * Une notification de l'app (décision 2026-11-19-contrat-centre-notifications) :
 * titre et texte dans la langue du compte, l'écran à ouvrir, lue ou non.
 */
export type AppNotification = {
  id: string;
  /** Le titre, calculé par le serveur dans la langue du lecteur (« Demande de séjour acceptée », « Partenaire modifié », « Message ») : la carte et la page (décision 2026-11-26-titre-calcule). */
  title: string;
  /** Statut en pastille sous le titre (« En attente », ton `warning`), ou `null`. */
  tag: StatusTagValue | null;
  body: string;
  /** Qui agit, lu à l'affichage : photo, nom, en ligne, sa page ; `null` (ancienne notification). */
  actor?: NotificationActor | null;
  /** Le texte sans le nom de qui agit, pour la carte ; `null` : `body`. */
  summary?: string | null;
  /** Message joint, saisi par un utilisateur (celui du membre, le motif d'un refus), ou `null`. */
  message: string | null;
  /** Écran de l'app à ouvrir (`/lists/offer.bookings`), ou `null`. */
  link: string | null;
  /** Liens en plus, sous le texte (« Voir l'annonce » → `/offers/12`). */
  links: { label: string; link: string }[];
  /** Passages du texte qui ouvrent un écran (« Paul Etoa » → `/members/37`). */
  text_links: { text: string; link: string; opens_in?: string | null }[];
  /** Libellé du bouton qui ouvre `link` (« Réservations reçues ») ; `null` : un libellé générique. */
  link_label: string | null;
  /** Un second bouton, à gauche du premier (« Annuler » → `/forms/offer.booking.cancel?record=9`), ou absent. */
  secondary_link?: string | null;
  /** Comment `link` et `secondary_link` s'ouvrent (contrat web 2026-12-19-ouverture-servie-partout) ; absent : comme avant. */
  link_opens_in?: string | null;
  secondary_link_opens_in?: string | null;
  secondary_link_label?: string | null;
  /** Lue ; pour la carte d'une demande, toutes ses étapes le sont. */
  /** Du fil d'un groupe (un partenaire), lu par tous ses membres ; faux : d'un destinataire seul (décision 2026-11-27-notification-group). */
  group?: boolean;
  /** La carte ouvre la conversation de son fil (`/conversations/{uuid}`, chantier 2026-12-08-conversations) ; absent : sa page. */
  open_link?: string | null;
  read: boolean;
  created_at: string | null;
  /** Formatées par le serveur (décision 2026-11-25-dates-formatees-serveur) : relative pour la carte (« il y a 5 min »), complète pour le détail. */
  date?: string | null;
  stamp?: string | null;
  /**
   * Sur la page d'une notification : le suivi de la demande, de la plus ancienne étape
   * à la plus récente, des deux côtés ; vide sans demande (décision 2026-11-20-suivi-demande).
   */
  history?: NotificationStep[];
  /**
   * Une conversation longue (décision 2026-12-09-conversation-par-pages-et-mes-offres) : `history` n'en sert que la
   * dernière page ; ce bouton, en tête, charge la précédente ; absent : tout est là.
   */
  history_more?: HistoryMore | null;
  /**
   * Sur la page d'une notification : des encadrés sous la conversation (l'avis du membre, décision
   * 2026-12-02-avis-encadre-demande) ; absent : aucun.
   */
  boxes?: NotificationBox[];
  /**
   * Sur la page d'une notification : l'en-tête sous la pastille, donné par le module du fil (une demande : le nom du
   * logement vers sa fiche, et son titre composé) ; `null` (ou absent) : le texte de la notification à la place
   * (décision 2026-11-26-booking-summary).
   */
  heading?: NotificationHeading | null;
  /**
   * Sur la page d'une notification : des lignes sous l'en-tête, données par le module du fil (les dernières
   * modifications d'un partenaire) ; `null` (ou absent) : aucune (décision 2026-11-26-partenaire-dernieres-modifications).
   */
  lines?: SummaryLine[] | null;
  /** Le titre des lignes dans le panneau « Info » (« Détail demande de séjour ») ; `null` : aucun (décision 2026-11-27-detail-sans-zone-fixe). */
  lines_title?: string | null;
  /**
   * Le menu ⋮ de la page, servi avec elle (décision 2026-11-27-menu-notification-serveur), dans l'ordre : `link` ouvre un
   * écran de l'app (ou un formulaire du profil dans un panneau) ; sans `link`, le panneau que nomme `key` (`info`,
   * `lines`, `partner`).
   */
  menu?: NotificationMenuEntry[];
  /**
   * Sur la page d'une notification du fil d'une demande : la demande, ajoutée par le
   * module Offer (décision 2026-11-20-notification-generique) ; absent sinon.
   */
  booking?: NotificationBooking | null;
  /** Le texte dans « Info » même sous un en-tête (un abonnement, décision 2026-12-04-info-texte-abonnement). */
  info_text?: boolean;
  /** Sous le titre de la barre, le type du fil (« Réservation », « Abonnement », décision 2026-12-04-type-sous-le-titre). */
  type_label?: string | null;
  /** Des lignes dans « Info » sans demande (l'offre d'un message : prix, adresse, disponibilité, décision 2026-12-04-info-lignes-message). */
  info_lines?: SummaryLine[] | null;
};

/** L'en-tête de la page d'une notification : un titre, en lien vers `link` s'il y en a un, et un sous-titre. */
/** `tag` : le statut d'un partenaire, sous le titre de la barre, pour ses comptes (décision 2026-12-03-statut-sous-le-titre). */
/** `title_style` `title` : le titre en grand, comme celui d'une page (le nom d'un pack dans son fil). */
export type NotificationHeading = { title: string; subtitle: string | null; link: string | null; opens_in?: string | null; tag?: StatusTagValue | null; title_style?: 'title' | null };

/** Une demande, en léger : son offre et ses lignes à afficher. */
export type NotificationBooking = {
  id: string;
  offer_id: string;
  type: 'stay' | 'visit';
  status: 'pending' | 'accepted' | 'refused' | 'cancelled';
  check_in: string;
  check_out: string | null;
  guests: number | null;
  /** L'offre : son titre saisi et son type de location, rédigé (« Location meublée »). */
  /** `property_type` : le type de logement (« Appartement »), à côté du type de location ; absent d'un serveur plus ancien. */
  offer: { title: string | null; rental_type: string | null; property_type?: string | null };
  /** Le titre composé sans la ville (« Location meublée · Studio »), sous le nom du logement (décision 2026-11-22-detail-titre-compose-sans-ville) ; `null` (ou absent) : aucun. */
  composed_title?: string | null;
  /**
   * Les lignes à afficher, dans l'ordre, libellé et valeur rédigés (décision
   * 2026-11-20-lignes-demande) : `guests`, `arrival`, `departure` (ou `visit`,
   * `second`), `days`, `price`, `total`.
   */
  lines: BookingLine[];
};

/** Une étape du suivi d'une demande : « Demande acceptée », qui, son message, sa date. */
export type NotificationStep = {
  id: string;
  label: string;
  actor: NotificationActor | null;
  message: string | null;
  created_at: string | null;
  /** Le moment de l'étape, formaté par le serveur (« 10:30 », « 18 nov. 2026 10:30 », décision 2026-11-25-dates-formatees-serveur). */
  stamp?: string | null;
  /** Pour une étape du lecteur : sa notification envoyée, remise (l'autre s'est connecté depuis), lue ; `null` sinon. */
  /** Une étape modifiée (« Demande modifiée ») : « Modifié » avant sa date. */
  edited?: boolean;
  delivery?: 'sent' | 'delivered' | 'read' | null;
};

/** Qui agit dans une notification (décision 2026-11-19-page-membre). */
export type NotificationActor = {
  id: string;
  name: string;
  initials: string;
  photo: string | null;
  online: boolean;
  link: string;
  /** Comment `link` s'ouvre (décision web 2026-12-19-sans-indication-une-page) ; absent : en page. */
  opens_in?: string | null;
};

/** Une page de notifications, et les filtres de la liste (décision 2026-11-20-filtres-notifications). */
export type NotificationPage = {
  items: AppNotification[];
  next_cursor: string | null;
  /** Le nombre de cartes, rédigé (« 12 notifications »), recherche et filtres compris (décision 2026-11-22-notifications-nombre). */
  count?: string;
  /** Le titre de l'écran (« Réservations » depuis la page d'une offre) ; absent : celui de l'app (décision 2026-12-05-titre-liste-notifications-servi). */
  title?: string | null;
  filters?: FormFieldDefinition[];
};

/** Une ligne d'une demande ; `link` : un écran de l'app ouvert par la valeur (le nom de l'hôte ou du membre → `/members/12`). */
/** Une ligne d'une page de notification, libellé et valeur ; `link` : un écran de l'app ouvert par la valeur. */
export type SummaryLine = { key: string; label: string; value: string; link?: string | null; opens_in?: string | null };

/** Une ligne d'une demande. */
export type BookingLine = SummaryLine;

/** Une entrée du menu ⋮ de la page d'une notification. */
export type NotificationMenuEntry = {
  key: string;
  label: string;
  link: string | null;
  /** Comment `link` s'ouvre (`page`, `sheet`, `modal`, contrat web 2026-12-19-ouverture-servie-partout) ; absent : comme avant. */
  opens_in?: string | null;
  /** L'enregistrement que désigne l'entrée (`partner` : l'identifiant du partenaire) ; `null` (ou absent) : aucun. */
  record?: string | null;
  /** Ce que dit son panneau quand il n'a rien à montrer (« Aucune modification enregistrée. ») ; `null` (ou absent) : rien (décision 2026-11-27-menu-entrees-vides). */
  empty?: string | null;
};

/** Un encadré servi : un titre, une pastille, une note (étoiles et texte), un texte, une date ; chacun facultatif sauf le titre. */
export type NotificationBox = {
  title: string;
  /** `top` : en tête de page, avant la conversation (le récapitulatif, décision 2026-12-02-recapitulatif-demande) ; sinon dessous. */
  position?: 'top' | 'bottom';
  /** Une pastille de statut au-dessus du titre. */
  tag?: { label: string; tone: string } | null;
  rating?: number | null;
  rating_text?: string | null;
  text?: string | null;
  stamp?: string | null;
  /** Centré : sa pastille, son titre et son texte (le récapitulatif, décision 2026-12-04-recapitulatif-centre-sans-bordure). */
  centered?: boolean;
  /** Faux : sans bordure ; vrai par défaut. */
  bordered?: boolean;
  /** Sur un fond, celui des bulles de la conversation (décision 2026-12-04-encadre-sur-fond). */
  filled?: boolean;
  /**
   * Collé à la barre du haut, d'un bord à l'autre de l'écran, coins droits (le premier encadré du haut, décision
   * 2026-12-04-encadre-colle-a-la-barre).
   */
  attached?: boolean;
  /** `inline` : une ligne compacte, la pastille à gauche, le titre et le texte à droite, un trait dessous (décision 2026-12-04-encadre-ligne-compacte). */
  layout?: 'inline';
  /** À la taille de son contenu, centré, sans marge intérieure (le statut seul, décision 2026-12-04-encadre-statut-seul). */
  fit?: boolean;
};

/** Le bouton servi qui charge les messages précédents d'une conversation, et l'adresse de leur page. */
export type HistoryMore = { label: string; link: string };

/** Une page de messages précédents (`GET /api/v1/conversations/{uuid}/history?before=`). */
export type HistoryPage = { history: NotificationStep[]; history_more: HistoryMore | null };
