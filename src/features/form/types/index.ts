/**
 * Définition d'un formulaire telle que l'API l'envoie (`GET /api/v1/forms/{form}`,
 * `FormResource` du contrat `openapi.json`). L'app l'affiche, sans rien décider.
 */

import type { ServedAction } from '@/shared/components/ActionIcon';
import type { ReviewReplyData } from '@/shared/components/ReviewReply';

export type FieldType =
  | 'text'
  | 'hidden'
  | 'email'
  | 'password'
  | 'number'
  | 'textarea'
  | 'select'
  | 'radio'
  | 'checkbox'
  | 'checkbox_group'
  | 'switch'
  /** Date seule, valeur `AAAA-MM-JJ` (vide : pas de date). */
  | 'date'
  /** Pays (indicatif) + numéro ; valeurs `<nom>` et `<nom>_country`. */
  | 'phone'
  /** Code de vérification à 6 chiffres. */
  | 'code'
  /** Choix parmi quelques options, en boutons côte à côte (ex. « E-mail | Téléphone »). */
  | 'segmented'
  /** Note en étoiles, valeur « 1 » à « 5 » (décision 2026-11-19-contrat-avis-offres). */
  | 'rating'
  /** Liste déroulante à choix multiples : la liste des options choisies. */
  | 'multiselect'
  /** Choix multiples en puces sur une ligne qui défile ; valeur : la liste des options choisies (décision 2026-11-26-filtres-en-puces). */
  | 'chips'
  /** Intervalle `[min, max]`, chaque borne facultative. */
  | 'range'
  /** Fichiers envoyés un à un ; valeur : la liste ordonnée de leurs identifiants (décision 2026-11-19-contrat-champ-upload-photos). */
  | 'upload'
  /** Liste de groupes de sous-champs, ajoutés et retirés ; valeur : la liste des groupes (décision 2026-11-19-contrat-offer-informations). */
  | 'repeater';

export type FieldOption = {
  value: string;
  label: string;
  /** Complément affiché (ex. l'indicatif d'un pays). */
  hint?: string | null;
  /** Liste dépendante : valeur du champ parent à laquelle l'option appartient. */
  parent?: string | null;
  /** Plusieurs parents : l'option appartient à chacun (décision 2026-12-06-vente-arbitrages-audit) ; absent : `parent` seul. */
  parents?: string[];
  /** Une image devant le libellé (la photo d'un logement, décision 2026-11-27-select-images) ; absente : aucune. */
  image?: string | null;
};

export type FormFieldDefinition = {
  name: string;
  type: FieldType;
  label: string | null;
  /** Libellé à ne pas afficher (le titre d'étape le dit déjà) ; absent : affiché (décision 2026-11-19-nuit-ordre-photos-libelle). */
  label_hidden?: boolean;
  placeholder: string | null;
  help: string | null;
  /** `danger` : l'aide en rouge, comme un avertissement (décision 2026-12-08-aide-en-rouge) ; absent : en gris. */
  help_tone?: 'danger' | string | null;
  /** Une note avant le libellé : un avertissement (décision 2026-11-22-champ-note) ; absente : aucune. */
  notice?: string | null;
  /** Boutons radio en cartes, une par option (les abonnements, décision 2026-12-04-abonnements-en-cartes), ou en puces qui défilent (décision 2026-12-12-radios-en-puces) ; absent : boutons simples. */
  /** `list` : un choix multiple ouvert dans le formulaire, sa recherche et ses options à cocher (décision web 2026-12-15-selecteur-dans-le-panneau). */
  display?: 'cards' | 'chips' | 'list' | null;
  required: boolean;
  /** Affiché, non modifiable, jamais envoyé. */
  readonly?: boolean;
  /** Option unique choisie d'office (ex. le seul pays actif) : non modifiable, mais envoyée. */
  locked?: boolean;
  /** Affiché (et envoyé) seulement quand le champ `field` vaut `value`. */
  /** Afficher seulement quand `field` vaut `value`, ou l'une des `values`. */
  visible_when?: VisibilityCondition | null;
  /** Obligatoire seulement quand cette condition est remplie (la surface d'un terrain, décision 2026-12-06-terrain-surface-titre-obligatoires). */
  required_when?: VisibilityCondition | null;
  /** D'autres conditions, toutes à remplir aussi (décision 2026-12-06-vente-arbitrages-audit) ; absent ou vide : aucune. */
  visible_when_also?: VisibilityCondition[];
  /** Changer la valeur recharge le formulaire avec `?<nom>=<valeur>` (décision 2026-11-19-contrat-langue-saisie-allemand). */
  reloads?: boolean;
  /** Liste dépendante : nom du champ parent. */
  depends_on?: string | null;
  /** Nombre maximal de caractères (textarea : 1 000 par défaut), ou `null`. */
  max_length?: number | null;
  /** Bornes du calendrier d'une date (`AAAA-MM-JJ` ou `null`) ; absentes : toute date (décision 2026-11-19-bornes-des-dates). */
  /**
   * Les bornes du champ et son incrément, une seule notion (décision 2026-11-27-cle-range) : une date (`AAAA-MM-JJ` ou
   * `null`, sans incrément) ou une note (nombres) ; absent pour un autre champ.
   */
  range?: { min: string | number | null; max: string | number | null; step?: number | null } | null;
  /** Une note : ses étoiles affichées ou non (décision 2026-11-27-note-bornes-etoiles). */
  stars?: boolean | null;
  /** Les formats de ses dates (options d'`Intl.DateTimeFormat`), servis par l'API (décision 2026-11-25-dates-formatees-serveur). */
  date_formats?: Partial<import('../utils/dates').DateFormats> | null;
  /**
   * Grille de mois au lieu du sélecteur natif (décision 2026-11-19-contrat-calendrier-offre) :
   * jours indisponibles grisés ; `after` : le champ du début d'une période (les jours
   * comptent alors comme des nuits). Absente : sélecteur natif.
   */
  calendar?: { unavailable: string[]; after: string | null } | null;
  /** Liste déroulante : une recherche en tête des options, quel que soit leur nombre ; absent : au-delà de 12. */
  searchable?: boolean;
  /** Choix multiple : au plus ce nombre d'options cochées (les places libres d'un pack, décision web 2026-12-15-selecteur-dans-le-panneau). */
  max_selected?: number | null;
  /** Au plus ce nombre d'options affichées, la recherche trouve les autres (décision 2026-11-27-select-limite) ; absent : `SEARCHABLE_LIMIT` pour une liste à rechercher, toutes sinon. */
  search_limit?: number | null;
  /** Une liste dans le panneau : sa recherche à partir de ce nombre d'options ; absent : `SEARCH_FROM` (10). */
  search_from?: number | null;
  /** Un filtre de liste sans l'option « Tous » (décision 2026-11-25-region-sans-tous) ; absent : avec. */
  all_option?: boolean;
  /** Un filtre propre au pays (région, ville…), remis à zéro quand on change de pays (décision 2026-11-25-region-en-tete-recherche). */
  country_scoped?: boolean;
  /** `top` : un filtre de liste dessiné en boutons au-dessus de la recherche, hors du panneau « Filtres » (décision web 2026-12-10-avis-filtre-en-haut) ; absent : dans le panneau. */
  placement?: 'top';
  /** Unité affichée après la valeur (« m² »), ou `null` (décision 2026-11-18-fiche-offre). */
  suffix?: string | null;
  /**
   * Unité qui suit la valeur d'un autre champ (`suffixes` : valeur => unité, « true »
   * ou « false » pour une case) ; `suffix` à défaut (décision 2026-11-18-unite-prix-chambres).
   */
  suffix_when?: { field: string; suffixes: Record<string, string> } | null;
  /**
   * Suggestions pendant la saisie d'un texte : point d'API relatif (`/v1/…`), appelé
   * avec `?q=` ; `null` (ou absent) : aucune (décision 2026-11-19-contrat-adresse-offre-recherche).
   */
  suggestions?: string | null;
  /** Champ de fichiers (`upload`) : limites déclarées par l'API ; `null` (ou absent) pour un autre type. */
  upload?: UploadSettings | null;
  /** Liste de groupes (`repeater`) : sous-champs d'un groupe, nombre maximal, libellé du bouton d'ajout ; `null` (ou absent) pour un autre type. */
  repeater?: RepeaterSettings | null;
  default: unknown;
  options: FieldOption[];
};

/** Un fichier déjà enregistré : son identifiant (la valeur du champ) et son adresse. */
export type UploadedFileRef = { id: string; url: string };

/**
 * Limites d'un champ de fichiers, déclarées par Laravel (décision
 * 2026-11-19-contrat-champ-upload-photos) : types MIME acceptés, taille maximale
 * d'un fichier (Ko), nombre maximal, adresse d'envoi (relative à l'API), fichiers
 * déjà enregistrés.
 */
export type UploadSettings = {
  accept: string[];
  max_size_kb: number;
  max_files: number;
  /** Libellé du bouton d'ajout (« Ajouter un logo ») ; à défaut, celui de l'app (décision 2026-11-24-champ-fichier-libelle-ajout). */
  add_label?: string | null;
  endpoint: string;
  files: UploadedFileRef[];
};

/** Réglages d'une liste de groupes, déclarés par Laravel. */
export type RepeaterSettings = {
  fields: FormFieldDefinition[];
  max_items: number;
  add_label: string | null;
  /** Chaque groupe dans un panneau à la hauteur de son contenu, avec ses libellés (décision 2026-12-05-repeater-en-panneau) ; absent : une section qui s'ouvre sur place. */
  panel?: { submit: string; remove: string } | null;
};

/** Un groupe d'une liste : sous-champ => valeur (un sous-champ `hidden` garde l'identifiant). */
export type RepeaterItem = Record<string, string>;

/** Une suggestion : la valeur du champ, son libellé, et les autres champs qu'elle remplit. */
export type FieldSuggestion = { value: string; label: string; fill: Record<string, string> };

export type FormDefinition = {
  name: string;
  /** Titre affiché au-dessus du formulaire, ou `null`. */
  title: string | null;
  /** Le titre de la barre du haut ; absent ou `null` : le titre (décision 2026-11-22-formulaire-titre-navigation). */
  navigation_title?: string | null;
  /** Sous le titre de la barre d'un panneau, en gris (décision web 2026-12-13-panneau-sous-titre). */
  navigation_subtitle?: string | null;
  /** Sous-titre affiché sous le titre, ou `null`. */
  subtitle: string | null;
  /** Une description sous le sous-titre, en gris (le titre d'une offre, décision 2026-11-22-formulaire-description) ; absente : aucune. */
  description?: string | null;
  /** Une note à part, sous le titre et le sous-titre : un avertissement (décision 2026-11-22-formulaire-note) ; absente : aucune. */
  notice?: string | null;
  /** Alignement du titre, du sous-titre et des titres d'étape ; absent : `start` (décision 2026-11-19-alignement-titre-formulaire). */
  title_align?: 'start' | 'center';
  /** Dans un panneau : vrai, à la hauteur du formulaire ; faux ou absent, à la hauteur maximale (décision 2026-12-01-panneau-hauteur-servie). */
  fit_content?: boolean;
  /** La croix du panneau ou de la page ; `false` : aucune (décision 2026-12-01-sans-croix-servi). Absent : la croix. */
  closable?: boolean;
  /** Une personne en tête : sa photo ronde ou ses initiales, bordée de vert en ligne, son nom (décision 2026-12-05-membre-formulaire-servi). */
  avatar?: FormAvatar | null;
  /** Un avis à lire sous l'en-tête, comme une carte d'avis ; absent : aucun (décision web 2026-12-10-avis-lecture-carte). */
  review?: FormReview | null;
  /** Le bouton fixe d'un formulaire qui n'envoie rien (« Ouvrir la discussion ») ; `null` ou absent : aucun (décision web 2027-01-01-mon-signalement-en-panneau). */
  footer_action?: ServedAction | null;
  fields: FormFieldDefinition[];
  /** Étapes, dans l'ordre ; vide (ou absent) pour un formulaire d'un seul tenant. */
  steps?: FormStep[];
  /** `false` : pas de « Étape 2 sur 3 » au-dessus des étapes (décision web 2026-12-16-prendre-un-pack-depuis-une-offre). */
  step_progress?: boolean;
  /** Vrai : le sous-titre et la description à la première étape seulement (décision web 2026-12-16-prendre-un-pack-depuis-une-offre). */
  intro_first_step?: boolean;
  /** Liens sous le formulaire, chacun ouvre un autre formulaire (« Vérifier mon adresse ») ; vide ou absent : aucun (décision 2026-11-27-formulaire-liens). */
  links?: FormLink[];
  /**
   * Actions sous le formulaire, après le bouton d'envoi et les liens, dans l'ordre servi (« Envoyer un nouveau code »,
   * « Mot de passe oublié ? ») ; vide ou absent : aucune (décision 2026-11-28-actions-sous-formulaire).
   */
  after_submit?: FormAction[];
  submit: FormSubmit;
};

/** Un lien sous un formulaire : son texte et le formulaire qu'il ouvre (`/forms/[form]`). */
export type FormLink = { label: string; form: string; opens_in?: string | null };

/**
 * Un formulaire qu'une action ouvre à la place du contenu courant : l'app appelle `GET forms/{name}` avec `params` en
 * query string (`auth.session.new-password`, `{ challenge, reset: 1 }`).
 */
/** `opens_in` à `sheet` : par-dessus le panneau qui l'ouvre (décision web 2027-01-01-supprimer-avis-formulaire). */
export type FormTarget = { name: string; params: Record<string, string | number | boolean>; opens_in?: string };

/**
 * Une action sous un formulaire (décision 2026-11-28-actions-sous-formulaire) : un lien texte (`link`) ou un bouton
 * secondaire (`button`). Elle appelle une route (`submission`, avec `body`), ouvre un autre formulaire à la place du
 * contenu courant (`form`), ou ouvre une page web (`url`).
 */
/** `subtitle` : une ligne sous le nom, « Membre depuis décembre 2026 » (décision 2026-12-05-avatar-sous-titre). */
/**
 * Une personne, ou une chose, en tête d'un formulaire servi ; `shape` `square` : un logo entier dans un carré arrondi
 * (décision web 2026-12-13-invitation-recue-formulaire) ; `shape` `rounded` : une photo en rectangle aux coins
 * arrondis (la photo d'une offre, décision 2026-12-10-avis-photo-et-regle), ronde sinon.
 */
export type FormAvatar = { name: string; initials: string; photo: string | null; online: boolean; subtitle?: string | null; shape?: 'round' | 'rounded' | 'square' };

/** Un avis à lire : la note (sur 5), la date formatée par le serveur, le texte. */
/** Un avis à lire ; `reply`, la réponse dessous (contrat web 2026-12-29-repondre-publiquement-a-un-avis). */
/**
 * Un avis à lire sous l'en-tête (décision web 2026-12-10-avis-lecture-carte) ; `action` : son drapeau, à droite (décision web
 * 2027-01-01-drapeau-par-texte) ; `answer` : « Répondre », le bouton fixe du panneau.
 */
export type FormReview = { rating: number; date?: string | null; text?: string | null; action?: ServedAction | null; reply?: ReviewReplyData | null; answer?: ServedAction | null };

export type FormAction = {
  type: 'link' | 'button';
  /** Identifiant stable : l'identifiant de test `form-action-<key>`. */
  key: string;
  label: string;
  /** Texte avant le lien (« Vous ne l'avez pas reçu ? »). */
  prefix?: string;
  /** L'envoi décrit par l'API, avec le corps à envoyer. */
  submission?: Omit<FormSubmit, 'label'> & { body?: Record<string, unknown> };
  /** Le formulaire ouvert à la place du contenu courant. */
  form?: FormTarget;
  /** Une page web ouverte dans le navigateur de l'app (les conditions d'utilisation, décision 2026-11-29-consentements). */
  url?: string;
  /** Détachée de l'action précédente : un écart plus grand au-dessus (décision 2026-11-30-action-espacee). */
  spaced?: boolean;
  /** Au centre, même quand le titre du formulaire est à gauche (décision web 2027-01-01-supprimer-avis-centre). */
  centered?: boolean;
  /** La question posée avant (« Retirer ce membre du groupe ? »), décision 2026-12-05-membre-formulaire-servi. */
  confirm?: string;
  /** En rouge, sa confirmation aussi. */
  destructive?: boolean;
};

/**
 * Bouton d'envoi. Pour un formulaire que l'app envoie sans le connaître d'avance
 * (formulaires du profil), l'API décrit aussi l'envoi et sa suite.
 */
export type FormSubmit = {
  label: string;
  /** Méthode HTTP de l'envoi. */
  method?: string;
  /** Point d'API, relatif à l'API (`/v1/…`). */
  endpoint?: string;
  /** Action irréversible : bouton rouge. */
  destructive?: boolean;
  /**
   * Vrai : aucun bouton d'envoi, ni dans la barre fixe ni sous les champs ; l'envoi vient du champ code complet
   * (contrat 2026-11-28-panneau-et-profil, point 1). `label` reste servi.
   */
  hidden?: boolean;
  /**
   * Vrai : le bouton d'envoi sous les champs, dans le contenu, même dans un écran à barre fixe (décision
   * 2026-11-28-bouton-dans-le-contenu).
   */
  inline?: boolean;
  /**
   * Suite au succès, avec le message à afficher : `profile` (retour au profil),
   * `sign-out` (déconnexion), `back` (retour à l'écran précédent, une liste), `stay` (l'app reste sur place et
   * affiche le message : une action sous un formulaire) ou `reload` (le message, puis le même formulaire rechargé, mêmes
   * paramètres, pour montrer les données à jour). Une réponse défi (`{ challenge, channel, destination }`) passe
   * d'abord par la page du code.
   */
  success?: { action: string; message: string };
};

/** Une condition d'affichage : le champ `field` vaut l'une des valeurs `values` (à défaut, `value`). */
export type VisibilityCondition = { field: string; value: string; values?: string[] };

/** Une étape : titre facultatif et noms des champs qu'elle affiche. */
export type FormStep = {
  title: string | null;
  /** Texte sous le titre de l'étape, ou `null`. */
  subtitle?: string | null;
  fields: string[];
  /** Ses conditions, toutes à remplir ; une étape cachée est sautée (décision 2026-12-06-vente-arbitrages-audit). */
  visible_when?: VisibilityCondition[];
  /** Le libellé de son bouton vers l'étape suivante (« Prendre ce pack ») ; absent : « Suivant » (décision web 2026-12-16-prendre-un-pack-depuis-une-offre). */
  next_label?: string | null;
  /** Vrai : son bouton sous ses champs, dans le contenu, au lieu de la barre fixe du bas (décision web 2026-12-16-prendre-un-pack-depuis-une-offre). */
  inline_submit?: boolean;
  /** Son bouton seulement une fois ce champ rempli (une option choisie) ; absent : toujours (décision web 2026-12-16-les-packs-en-panneau). */
  submit_when_filled?: string | null;
};

/**
 * Ce que l'API rend d'une étape valable, à lire en tête de la suivante (contrat web 2026-12-28-total-avant-envoi) : un
 * texte, et des lignes déjà écrites ; `strong` : en gras (le total).
 */
export type FormStepSummary = { text: string | null; lines: { label: string; value: string; strong: boolean }[] };

export type FormResponse = { data: FormDefinition };

/** Valeur d'un champ : texte, booléen (case, interrupteur), liste (cases multiples) ou liste de groupes. */
export type FieldValue = string | boolean | string[] | RepeaterItem[];

export type FormValues = Record<string, FieldValue>;

/** Erreurs de validation renvoyées par l'API (422), par nom de champ. */
export type FormErrors = Record<string, string[]>;

/** Ce que reçoit chaque composant de champ. */
export type FieldProps<V extends FieldValue = FieldValue> = {
  field: FormFieldDefinition;
  value: V;
  onChange: (value: V) => void;
  error?: string;
  disabled?: boolean;
  /** Touche « Entrée » / « OK » du clavier dans un champ texte : envoie le formulaire. */
  onSubmitEditing?: () => void;
  /** Champ téléphone : pays choisi (code ISO) et son changement. */
  country?: string;
  onCountryChange?: (country: string) => void;
  /** Champ téléphone : pays verrouillé (le seul actif), le numéro reste modifiable. */
  countryLocked?: boolean;
  /** Une suggestion choisie remplit d'autres champs (`{ zip, city }`). */
  onFill?: (values: Record<string, string>) => void;
  /** Toutes les erreurs de l'API : une liste de groupes y lit celles de ses sous-champs (`informations.0.title`). */
  errors?: FormErrors;
  /** Champ date d'une fin de période : la valeur du champ de début (`calendar.after`). */
  afterValue?: string;
};
