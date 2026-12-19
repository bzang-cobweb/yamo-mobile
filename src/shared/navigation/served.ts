import { router, type Href } from 'expo-router';

import { setFilterValues } from '@/features/list/utils/filters';

/**
 * Comment le serveur dit d'ouvrir ce qu'il sert (décision web 2026-12-19-contrat-ouverture-servie-partout) : `page`
 * (une vraie page, la flèche de retour), `sheet` (un panneau à la hauteur de son contenu), `modal` (la feuille plein
 * écran, avec sa propre pile). Un écran de l'app (une fiche, un fil) s'ouvre toujours en page.
 */
export type OpensIn = 'page' | 'sheet' | 'modal';

/**
 * Une cible servie, sous l'une de ses formes : un lien (`/forms/x?record=1`, `/lists/x`, `/pages/x`, `/members/7`,
 * `/offers/12`…), ou ses morceaux (`form` + `record`, `list` + `filter`, `menu`), et sa façon de s'ouvrir.
 */
export type ServedTarget = {
  link?: string | null;
  form?: string | null;
  record?: string | null;
  params?: Record<string, string> | null;
  list?: string | null;
  filter?: Record<string, string> | null;
  menu?: string | null;
  opens_in?: string | null;
};

/** Ce qu'une cible ouvre, une fois lue : ses cinq sortes. */
export type ResolvedTarget =
  | { kind: 'form'; form: string; record?: string; params?: Record<string, string>; page?: boolean }
  | { kind: 'list'; list: string; filter: Record<string, string> }
  | { kind: 'page'; page: string }
  | { kind: 'member'; id: string; role?: MemberRole }
  | { kind: 'screen'; href: string };

/** Un écran de l'app, avec au plus un paramètre (la même règle que les liens des notifications). */
const APP_LINK = /^\/[A-Za-z0-9._\-/]+(?:\?[a-z_]+=[A-Za-z0-9._-]+)?$/;
const FORM_LINK = /^\/(?:forms|profile)\/(page\/)?([^/?#]+)(?:\?(.*))?$/;
const PAGE_LINK = /^\/(?:pages|profile\/menu)\/([^/?#]+)$/;
const LIST_LINK = /^\/(?:profile\/)?lists\/([^/?#]+)$/;
/**
 * La page d'un membre, avec le rôle qu'il a pour celui qui l'ouvre (`?role=client|advertiser`, « Client » ou
 * « Annonceur » d'une réservation) : son panneau ne montre que la note de ce rôle (décision web
 * 2026-12-19-panneau-membre-note-du-role).
 */
const MEMBER_LINK = /^\/members\/(\d+)(?:\?role=(client|advertiser))?$/;

export type MemberRole = 'client' | 'advertiser';
/** Des écrans de l'app sous `/profile/…`, qui ne sont pas des formulaires. */
const NOT_FORMS = new Set(['menu', 'lists', 'code', 'page']);

function query(search: string | undefined): Record<string, string> {
  const values: Record<string, string> = {};
  for (const pair of (search ?? '').split('&')) {
    if (pair === '') {
      continue;
    }
    const [key, value = ''] = pair.split('=');
    values[decodeURIComponent(key)] = decodeURIComponent(value);
  }

  return values;
}

/** La sorte d'une cible servie, ou `null` si elle n'ouvre rien de connu. */
export function resolveServed(target: ServedTarget): ResolvedTarget | null {
  if (target.form) {
    return { kind: 'form', form: target.form, ...(target.record ? { record: target.record } : {}), ...(target.params ? { params: target.params } : {}) };
  }
  if (target.menu) {
    return { kind: 'page', page: target.menu };
  }
  // Une liste servie et ses filtres : elle prime sur le lien, gardé pour une app plus ancienne (les annonces d'un membre).
  if (target.list) {
    return { kind: 'list', list: target.list, filter: target.filter ?? {} };
  }
  const link = target.link ?? null;
  if (!link) {
    return null;
  }
  const form = FORM_LINK.exec(link);
  if (form && !NOT_FORMS.has(form[2])) {
    const { record, ...params } = query(form[3]);

    return { kind: 'form', form: decodeURIComponent(form[2]), ...(record ? { record } : {}), ...(Object.keys(params).length > 0 ? { params } : {}), page: form[1] !== undefined };
  }
  const page = PAGE_LINK.exec(link);
  if (page) {
    return { kind: 'page', page: decodeURIComponent(page[1]) };
  }
  const list = LIST_LINK.exec(link);
  if (list) {
    return { kind: 'list', list: decodeURIComponent(list[1]), filter: target.filter ?? {} };
  }
  const member = MEMBER_LINK.exec(link);
  if (member) {
    return member[2] ? { kind: 'member', id: member[1], role: member[2] as MemberRole } : { kind: 'member', id: member[1] };
  }

  return APP_LINK.test(link) ? { kind: 'screen', href: link } : null;
}

/** Le lien d'un formulaire, tel que `FormSheet` le lit (`/forms/x?record=1`). */
export function formSheetLink(target: Extract<ResolvedTarget, { kind: 'form' }>): string {
  const search = new URLSearchParams({ ...(target.params ?? {}), ...(target.record ? { record: target.record } : {}) }).toString();

  return `/forms/${encodeURIComponent(target.form)}${search ? `?${search}` : ''}`;
}

/** Le panneau d'une cible, quand l'écran ne sait pas l'ouvrir lui-même : l'hôte de la racine de l'app. */
type SheetRequest = { id: number; target: Exclude<ResolvedTarget, { kind: 'screen' }>; onDone?: (message: string) => void };

let sheets: SheetRequest[] = [];
let nextId = 1;
const listeners = new Set<() => void>();

function emit() {
  for (const listener of listeners) {
    listener();
  }
}

/** Les panneaux ouverts par l'hôte de la racine, du plus ancien au plus récent (pour `useSyncExternalStore`). */
export function servedSheets(): SheetRequest[] {
  return sheets;
}

export function subscribeServedSheets(listener: () => void): () => void {
  listeners.add(listener);

  return () => listeners.delete(listener);
}

/** Ferme le panneau `id` de l'hôte de la racine. */
export function closeServedSheet(id: number) {
  sheets = sheets.filter((sheet) => sheet.id !== id);
  emit();
}

/** Ouvre `target` dans un panneau de l'hôte de la racine. */
export function openServedSheet(target: Exclude<ResolvedTarget, { kind: 'screen' }>, onDone?: (message: string) => void) {
  sheets = [...sheets, { id: nextId++, target, onDone }];
  emit();
}

/** Ferme tous les panneaux de l'hôte de la racine (tests). */
export function resetServedSheets() {
  sheets = [];
  emit();
}

export type OpenServedOptions = {
  /** Sans `opens_in` servi : la façon de cet endroit, ce qu'il faisait avant (le défaut : modale pour un formulaire, page sinon). */
  fallback?: OpensIn;
  /** Un panneau que l'écran sait ouvrir lui-même (son formulaire en panneau, au-dessus de sa liste) : vrai s'il l'a ouvert. */
  sheet?: (target: Exclude<ResolvedTarget, { kind: 'screen' }>) => boolean;
  /** Après un envoi dans un panneau de l'hôte de la racine : son message (l'écran se recharge s'il le veut). */
  onDone?: (message: string) => void;
};

/**
 * Ouvre une cible servie là où le serveur le dit : un écran de l'app en page ; un formulaire, une liste, une page
 * servie ou un profil en page, en modale (un formulaire) ou en panneau. Le seul geste de l'app pour ce que sert le
 * serveur (contrat web 2026-12-19-ouverture-servie-partout). Rend faux si la cible n'ouvre rien de connu.
 */
export function openServed(target: ServedTarget, options: OpenServedOptions = {}): boolean {
  const resolved = resolveServed(target);
  if (resolved === null) {
    return false;
  }
  if (resolved.kind === 'screen') {
    router.push(resolved.href as Href);

    return true;
  }
  const served = target.opens_in === 'page' || target.opens_in === 'sheet' || target.opens_in === 'modal' ? target.opens_in : null;
  const mode: OpensIn = served ?? (resolved.kind === 'form' && resolved.page ? 'page' : (options.fallback ?? (resolved.kind === 'form' ? 'modal' : 'page')));

  if (mode === 'sheet') {
    if (!options.sheet?.(resolved)) {
      openServedSheet(resolved, options.onDone);
    }

    return true;
  }

  switch (resolved.kind) {
    case 'form': {
      const params = { ...(resolved.params ?? {}), form: resolved.form, ...(resolved.record ? { record: resolved.record } : {}) };
      router.push({ pathname: mode === 'page' ? '/forms/page/[form]' : '/forms/[form]', params });
      break;
    }
    case 'list':
      if (Object.keys(resolved.filter).length > 0) {
        setFilterValues(resolved.list, resolved.filter);
      }
      router.push({ pathname: '/lists/[list]', params: { list: resolved.list } });
      break;
    case 'page':
      router.push({ pathname: '/pages/[page]', params: { page: resolved.page } });
      break;
    case 'member':
      router.push({ pathname: '/members/[id]', params: { id: resolved.id } });
      break;
  }

  return true;
}
