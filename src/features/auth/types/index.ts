import type { ServedAction } from '@/shared/components/ActionIcon';
import type { FormSubmit } from '@/features/form/types';
import type { Locale, Translate } from '@/shared/i18n/messages';
import type { AppearancePreference } from '@/shared/theme/appearance';

/** Utilisateur renvoyé par l'API (`UserResource` du contrat `openapi.json`). */
export type User = {
  id: number;
  name: string;
  first_name: string;
  last_name: string;
  /** « Prénom Nom », calculé par l'API. */
  full_name: string;
  /** Initiales en majuscules sans accent, calculées par l'API (« EA »). */
  initials: string;
  gender: 'male' | 'female' | null;
  /** `AAAA-MM-JJ` ou `null`. */
  birth_date: string | null;
  country: { code: string; name: string; dial_code: string } | null;
  region: { id: number; name: string } | null;
  /** Description libre, non traduite, ou `null`. */
  description: string | null;
  /** Un compte a un e-mail et/ou un téléphone. */
  email: string | null;
  /** E.164 (`+41791234567`), ou `null`. */
  phone: string | null;
  /** Le même numéro au format international lisible (`+41 79 123 45 67`), pour l'affichage. */
  phone_international: string | null;
  /** Code ISO du pays de l'indicatif du téléphone. */
  phone_country: string | null;
  /** L'e-mail en partie masqué (« j•••@example.com »), celui qu'on affiche (décision 2026-11-27-email-telephone-masques). */
  email_masked?: string | null;
  /** Le numéro en partie masqué (« +41 ••• 67 »), celui qu'on affiche. */
  phone_masked?: string | null;
  /** L'e-mail est vérifié (un code reçu). */
  email_verified?: boolean;
  /** Le numéro est vérifié (un code reçu). */
  phone_verified?: boolean;
  last_seen_at: string | null;
  is_online: boolean;
  locale: Locale;
  /** L'apparence de l'app choisie par le membre (décision 2026-11-30-preference-apparence) ; absente : celle du téléphone. */
  appearance?: AppearancePreference;
  /** Vignette carrée de la photo de profil, ou `null` sans photo. */
  avatar_url: string | null;
};

/** Image choisie sur l'appareil, prête à l'envoi : son contenu JPEG en Base64. */
export type AvatarFile = { name: string; type: string; base64: string };

/**
 * Défi en cours : un code a été envoyé (`POST /auth/login`, `/auth/register`,
 * `/auth/me/email`, `/auth/me/phone`, ou code d'inscription suivant).
 */
export type Challenge = {
  challenge: string;
  channel: 'email' | 'sms';
  /** E-mail ou numéro masqué (`j•••@example.com`, `+41 ••• 67`). */
  destination: string;
};

/** Le canal d'un identifiant, tel que le formulaire `auth.login` le nomme (`channel`). */
export type LoginChannel = 'email' | 'phone';

/**
 * Le mot de passe à choisir après le code de l'inscription (décision 2026-11-30-connexion-et-inscription-separees) :
 * `create`, un compte sans mot de passe ; `register`, pas de compte (le mot de passe précède l'inscription). `null` :
 * le code du mot de passe oublié (son nouveau mot de passe a sa page).
 */
export type PasswordMode = 'create' | 'register' | null;


/** `POST /api/v1/auth/session`, réponse : connecté, ou l'inscription à remplir avec le même défi. */
export type SessionResponse = { data: User; token: string } | { next: 'register'; challenge: string };

/** Résultat de l'étape du mot de passe. */
export type SessionResult = { kind: 'session'; session: Session } | { kind: 'register'; challenge: string };

/** Session ouverte : l'utilisateur et le jeton de l'appareil. */
export type Session = { user: User; token: string };

/** `POST /api/v1/auth/codes/verify`, réponse brute de l'API. */
export type VerifyResponse =
  | Challenge
  | { data: User; token: string }
  | { data: User }
  | { next: 'password'; challenge: string; mode?: PasswordMode }
  | { next: 'exists'; challenge: string }
  | { next: 'restore'; challenge: string; deletion_date: string; /** Formatée par le serveur (2026-11-25-dates-formatees-serveur). */ deletion_date_text?: string | null };

/** Résultat d'un code validé. */
export type VerifyResult =
  /** Un autre code est attendu (inscription avec e-mail et téléphone). */
  | { kind: 'pending'; challenge: Challenge }
  /** Connexion ou inscription achevée. */
  | { kind: 'session'; session: Session }
  /** Changement d'e-mail ou de téléphone enregistré. */
  | { kind: 'user'; user: User }
  /** Inscription ou mot de passe oublié : code validé, le mot de passe à choisir suit (selon `mode`). */
  | { kind: 'password'; challenge: string; mode: PasswordMode }
  /** Inscription d'un identifiant qui a déjà un compte : il se connecte (décision 2026-11-30-connexion-et-inscription-separees). */
  | { kind: 'exists' }
  /** Connexion à un compte en attente de suppression : il peut être récupéré jusqu'à `deletionDate`, déjà formatée par le serveur. */
  | { kind: 'restore'; challenge: string; deletionDate: string };

/** `GET /api/v1/auth/me`. */
export type UserResponse = { data: User };

/**
 * Lien du menu du profil, défini par le serveur : il ouvre soit le formulaire
 * `form` (`/forms/[form]`), soit la liste `list` (`/lists/[list]`).
 * L'app les affiche et les envoie sans les connaître d'avance, ce qui permet
 * d'ajouter un lien sans nouvelle version de l'app.
 */
/** Un lien du menu du profil, et son groupe (« Compte », « Voyageur », « Hôte » ; décision 2026-11-19-contrat-reservations-logements-profil). */
/**
 * Un lien du menu du profil : il ouvre un formulaire (`form`), une liste (`list`) ou un sous-menu (`menu`, décision
 * 2026-11-27-menu-profil-icones-sous-menus) ; `icon` : le symbole devant le libellé, par plateforme.
 */
export type ProfileMenuItem = {
  key: string;
  label: string;
  form?: string;
  list?: string;
  menu?: string;
  /** Un formulaire ouvert en page plutôt qu'en modale (décision 2026-11-29-notifications-et-preferences-en-page). */
  page?: boolean;
  icon?: { ios: string; android: string } | null;
  /** La ligne grise sous le libellé (contrat 2026-11-28-panneau-et-profil, point 4) ; `null` ou absente : aucune. */
  description?: string | null;
  group?: { key: string; label: string };
  /** Un écran de l'app (« /notifications/12 ») ouvert tel quel (décision 2026-12-05-page-partenaire). */
  link?: string | null;
  /** Avec `form` : l'enregistrement et les paramètres du formulaire (une seule étape, `step`). */
  record?: string | null;
  params?: Record<string, string> | null;
  /** Avec `list` : ses filtres déjà choisis (les membres d'un partenaire, décision 2026-12-05-page-partenaire-membres-historique-statistiques). */
  filter?: Record<string, string> | null;
  /** Une ligne qui montre sans ouvrir (l'historique, les statistiques) : pas de cible, pas de chevron. */
  info?: boolean;
  /** Un lien qui ouvre garde tout le texte de sa ligne grise, au lieu d'une ligne coupée (« Dates » d'une réservation à modifier). */
  description_full?: boolean;
  /**
   * Avec `menu` : `sheet`, le sous-menu s'ouvre dans un panneau à la hauteur de son contenu, par-dessus la page
   * (« Statistiques » d'une offre ou d'un partenaire, décision 2026-12-07-statistiques-en-panneau) ; sinon, sa page.
   */
  opens_in?: 'sheet' | 'page' | string | null;
  /** Une action irréversible (« Supprimer » sur la page d'un pack) : un simple lien rouge, centré, sous les autres. */
  destructive?: boolean;
};

/** L'en-tête servi d'un sous-menu, comme le profil : une image, un titre, une ligne, des pastilles (décision 2026-12-05-page-partenaire). */
export type ProfileSubMenuHeader = {
  image?: string | null;
  /** Toutes les photos, à la place de `image` : en carrousel, ouvertes en galerie plein écran (`gallery`, en grand),
   *  comme la fiche d'une annonce (la page d'une annonce, d'une réservation ; décision web
   *  2026-12-18-reserves-app-espaces-et-galerie). */
  photos?: string[] | null;
  gallery?: string[] | null;
  /** Une pastille posée sur la photo, en haut à gauche (le statut d'une annonce, décision web
   *  2026-12-18-page-annonce-statut-sur-photo) ; sans photos, avec les autres pastilles. */
  image_tag?: { label: string; tone: string } | null;
  /** Sans `image`, sa place avec l'icône d'image manquante (décision 2026-12-05-page-partenaire-logo). */
  image_placeholder?: boolean;
  /** `rounded` : l'image en rectangle aux coins arrondis, comme la photo des panneaux d'avis ; ronde sinon (décision 2026-12-10-avis-photo-et-regle). */
  image_shape?: 'round' | 'rounded' | 'square' | null;
  /** Le lien sous l'image (« Modifier le logo »), comme un lien du menu (décision 2026-12-05-page-partenaire-logo). */
  link?: ProfileMenuItem | null;
  /** Absent ou vide : pas de titre (la barre de progression seule, « ne pas passer le titre et le sous titre de la progression »). */
  title?: string | null;
  subtitle?: string | null;
  /** Le nombre de lignes de `subtitle`, coupé au-delà ; absent : 2 (décision 2026-12-05-page-partenaire-ligne). */
  subtitle_lines?: number | null;
  tags?: { label: string; tone: string }[];
  /**
   * Une barre de progression sous le titre (la progression d'une annonce, « proposer une meilleure progression ») :
   * `value` de 0 à 1 ; `label`, le pourcentage écrit dans la barre (« 60 % ») ; `tone`, `primary` (la couleur de l'app)
   * ou une couleur de pastille (`success`). Absente : aucune.
   */
  progress?: { value: number; label?: string | null; tone?: string | null } | null;
};

/**
 * Une entrée du menu ⋮ servi d'un sous-menu (« Voir la page publique », « Supprimer » d'un partenaire, décision
 * 2026-12-05-page-partenaire-menu) : un écran (`link`), ou un envoi (méthode, point d'API, suite) après `confirm`.
 */
export type ProfileSubMenuAction = Partial<Omit<FormSubmit, 'label'>> & { key: string; label: string; link?: string | null; confirm?: string | null };

/**
 * Le bouton servi en bas d'un sous-menu (« Prolonger » d'un partenaire, décision 2026-12-05-page-partenaire-prolonger) :
 * il ouvre un formulaire (`form`, avec `record`), un écran (`link`), ou envoie sa demande après `confirm`.
 */
export type ProfileSubMenuFooter = Partial<Omit<FormSubmit, 'label'>> & {
  label: string;
  form?: string | null;
  record?: string | null;
  link?: string | null;
  confirm?: string | null;
  /**
   * Avec `form` : `sheet`, le formulaire s'ouvre dans un panneau à la hauteur qu'il sert, par-dessus la page (les boutons
   * de la page d'une demande, décision 2026-12-08-page-demande-boutons-en-panneau) ; sinon, sa page.
   */
  opens_in?: 'sheet' | 'page' | string | null;
  /**
   * Un sous-menu à ouvrir dans un panneau (`opens_in: 'sheet'`) : « Accepter » une demande en conflit montre d'abord les
   * demandes qui la chevauchent (décision 2026-12-08-accepter-conflits-en-panneau).
   */
  menu?: string | null;
  /** Une liste à ouvrir, ses filtres déjà choisis (« Voir d'autres annonces », décision web 2026-12-25-autres-annonces-si-l-annonceur-dit-non). */
  list?: string | null;
  filter?: Record<string, string> | null;
  /**
   * Un second bouton à côté, de la même forme (« Refuser » à côté d'« Accepter », « Annuler » à côté de « Modifier » sur la
   * page d'une demande, décision 2026-12-07-page-demande) ; en rouge, bordé, s'il est destructif.
   */
  secondary?: Omit<ProfileSubMenuFooter, 'secondary'> | null;
};

/** `GET /api/v1/auth/me/menu/{menu}` : un sous-menu, son titre, son en-tête, son menu ⋮ et son bouton du bas s'il en a, et ses liens. */
export type ProfileSubMenu = {
  title: string;
  /** Sous le titre, dans la barre, petit et gris (le titre de l'offre sous « Informations », décision web 2026-12-15-page-offre-titres-des-pages). */
  subtitle?: string | null;
  header?: ProfileSubMenuHeader | null;
  menu?: ProfileSubMenuAction[] | null;
  footer?: ProfileSubMenuFooter | null;
  data: ProfileMenuItem[];
  /** Un titre au-dessus de chaque groupe de liens (« Mon espace », décision web 2026-12-10-mon-espace-groupes). */
  grouped?: boolean;
  /** Ouvert dans un panneau : à la hauteur de son contenu plutôt qu'à la hauteur maximale (décision 2026-12-08-accepter-conflits-en-panneau). */
  fit_content?: boolean;
  /**
   * Une icône dans la barre du haut, à droite, qui ouvre `link` ; `badge` : un nombre en pastille (la discussion d'une
   * demande et ses non lues, décision 2026-12-08-discussion-dans-la-barre).
   */
  /** Une action servie, comme toute icône (`ActionIcon`, décision web 2026-12-15-composant-icone-action) : sa clé, son icône, ses non lues. */
  bar_action?: (ServedAction & { key: string; icon: { ios: string; android: string }; badge?: number | null }) | null;
};

export type AuthContextValue = {
  /** `true` tant que le jeton enregistré, l'utilisateur, les langues et les textes ne sont pas chargés. */
  isLoading: boolean;
  /** Démarrage impossible (pas de réseau, serveur injoignable) : l'app affiche l'écran hors ligne (textes locaux). */
  offline: boolean;
  /** Une nouvelle tentative est en cours. */
  isRetrying: boolean;
  /** Relance les chargements qui ont échoué. */
  retry: () => void;
  user: User | null;
  /** Langue de l'app : celle du compte, sinon la meilleure langue de l'appareil. */
  locale: Locale;
  t: Translate;
  /** Ouvre la session une fois le code validé (connexion, inscription). */
  signIn: (session: Session) => Promise<void>;
  signOut: () => Promise<void>;
  /** Remplace l'utilisateur connecté après une modification de son compte (langue…). */
  setUser: (user: User) => void;
};
