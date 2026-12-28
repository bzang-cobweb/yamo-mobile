import type { StatusTagValue } from '@/shared/components/StatusTag';
import type { Views } from '@/shared/components/ViewsCount';
import type { SeenTarget } from '@/shared/seen/SeenTracker';

/** Un partenaire de l'accueil, ses textes dans la langue de l'app (décision 2026-11-23-module-partenaires). */
export type Partner = {
  id: string;
  name: string;
  /** Le slug, tiré du nom (décision 2026-11-25-slug-url-offres-partenaires). */
  url: string | null;
  /** Facultatif (décision 2026-11-24-partenaire-slogan). */
  slogan?: string | null;
  description: string | null;
  /** Le lien vers son site, ouvert par le bouton. */
  website: string | null;
  cta_label: string | null;
  logo: string | null;
  /** Sur la page du partenaire seulement : son e-mail et son téléphone (décision 2026-11-24-partenaire-contact). */
  contact_email?: string | null;
  contact_phone?: string | null;
  /** Sur sa page, pour ses comptes seulement : sa pastille, comme dans « Mes partenaires » (décision 2026-11-24-partenaire-page-statut). */
  status?: StatusTagValue | null;
  /** Sur sa page, pour ses comptes seulement : ses vues (décisions 2026-11-25-partenaire-vues-sur-sa-page et 2026-11-25-vues-oeil). */
  views?: Views | null;
  /** Sur sa page, pour ses comptes seulement : ses clics (décision 2026-11-27-fiche-statistiques). */
  clicks?: PartnerCount | null;
  /** Sur sa page, pour ses comptes seulement : leur nombre, rédigé (« 3 membres »), et chacun, les administrateurs d'abord (décision 2026-11-27-partenaire-membres). */
  members_label?: string | null;
  members?: PartnerMember[] | null;
};

/** Un compte d'un partenaire : sa photo, son nom, sa page, son e-mail et son téléphone ; la pastille « Administrateur » s'il l'est. */
export type PartnerMember = {
  id: string;
  name: string;
  initials: string;
  photo: string | null;
  /** En ligne : la bordure de sa photo en vert (décision 2026-11-27-membres-photo-en-ligne). */
  online: boolean;
  link: string;
  /** Ses coordonnées, entre comptes d'un même partenaire (décision 2026-11-27-partenaire-membre-panneau). */
  email: string | null;
  phone: string | null;
  /** Les mêmes, en partie masqués : ceux qu'on affiche ; les vrais restent dans les liens (décision 2026-11-27-email-telephone-masques). */
  email_masked?: string | null;
  phone_masked?: string | null;
  is_admin: boolean;
  /** Le lecteur peut-il changer `is_admin` de ce compte ? Un administrateur, pour les autres que lui (décision 2026-11-27-membre-administrateur). */
  can_change_admin: boolean;
  /** Le lecteur peut-il retirer ce compte ? Les mêmes : un administrateur, pour les autres que lui (décision 2026-11-27-membre-retirer). */
  can_remove: boolean;
  tag: StatusTagValue | null;
};

/**
 * « Devenir partenaire », décrit par l'API : connecté, le formulaire d'ajout ; visiteur, la connexion (décisions
 * 2026-11-24-devenir-partenaire et 2026-11-25-accueil-carte-devenir-partenaire).
 */
export type PartnerBecome = { label: string; form: string | null; link: string | null };

/** Les partenaires de l'accueil, et la carte « Devenir partenaire » au bout du carrousel (`null` : pas de carte). */
export type HomePartners = {
  partners: Partner[];
  become: PartnerBecome | null;
  /** Où signaler les logos vus à l'écran (décision web 2026-12-20-vues-reelles) ; `null` : rien à signaler. */
  seen?: SeenTarget | null;
};

/** Un nombre servi avec son libellé (« 3 clics »). */
/** `count_text` : le nombre abrégé par le serveur, « 1,2 K » (décision web 2026-12-29-nombres-en-k) ; absent : `count`. */
export type PartnerCount = { count: number; count_text?: string; label: string };
