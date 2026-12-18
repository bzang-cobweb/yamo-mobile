import type { Href } from 'expo-router';
import { Fragment, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ListSheet } from '@/features/list/components/ListSheet';
import { setFilterValues } from '@/features/list/utils/filters';
import { MemberSheet, memberIdOf } from '@/features/offer/components/MemberSheet';
import { ThemedText } from '@/shared/theme/components/themed-text';
import { Spacing } from '@/shared/theme/theme';

import type { ProfileMenuItem } from '../types';
import { ProfileMenuLink } from './ProfileMenuLink';

/**
 * Un lien sans nom de formulaire, de liste ni de sous-menu (réponse d'un serveur plus ancien, mise en cache, ou cible
 * inconnue) est ignoré au lieu de faire planter l'écran.
 */
function isName(name: unknown): name is string {
  return typeof name === 'string' && name !== '';
}

/** Route ouverte par un lien du menu : un écran, son formulaire, sa liste ou son sous-menu. */
export function menuHref({ form, list, menu, page, link, record, params }: ProfileMenuItem): Href | null {
  // Un écran servi tel quel, une notification (décision 2026-12-05-page-partenaire).
  if (isName(link)) {
    return link as Href;
  }

  // Un formulaire lié à un enregistrement, avec ses paramètres (une seule étape, décision 2026-12-05-page-partenaire).
  if (isName(form) && (isName(record) || (params && Object.keys(params).length > 0))) {
    return { pathname: '/profile/[form]', params: { ...(params ?? {}), form, ...(isName(record) ? { record } : {}) } };
  }

  // Un formulaire marqué `page` : en page, avec la flèche de retour (décision 2026-11-29-notifications-et-preferences-en-page).
  if (isName(form) && page === true) {
    return { pathname: '/profile/page/[form]', params: { form } };
  }

  if (isName(form)) {
    return { pathname: '/profile/[form]', params: { form } };
  }

  if (isName(menu)) {
    return { pathname: '/profile/menu/[menu]', params: { menu } };
  }

  return isName(list) ? { pathname: '/lists/[list]', params: { list } } : null;
}

/** Les liens d'un menu du profil, dans l'ordre servi, chacun avec son icône (décision 2026-11-27-menu-profil-icones-sous-menus). */
/** Le lien d'un formulaire servi `opens_in: 'sheet'`, tel que `FormSheet` l'ouvre (`/profile/<formulaire>?record=…`). */
function sheetFormLink({ form, record }: ProfileMenuItem): string | null {
  if (!isName(form)) {
    return null;
  }

  return `/profile/${form}${isName(record) ? `?record=${encodeURIComponent(record)}` : ''}`;
}

/** Les clés des liens qui ouvrent un groupe, dans l'ordre servi. */
function firstOfGroups(items: ProfileMenuItem[]): Set<string> {
  return new Set(items.filter((item, index) => item.group !== undefined && item.group.key !== items[index - 1]?.group?.key).map((item) => item.key));
}

export function ProfileMenuLinks({
  items,
  onOpenSheet,
  onOpenForm,
  onLeave,
  grouped = false,
}: {
  items: ProfileMenuItem[];
  /** Un titre au-dessus de chaque groupe servi (« Voyageur », « Hôte », « Partenaires ») : « Mon espace » (décision web 2026-12-10-mon-espace-groupes). */
  grouped?: boolean;
  /** Ouvrir un sous-menu servi `opens_in: 'sheet'` dans un panneau. */
  onOpenSheet?: (menu: string) => void;
  /** Ouvrir un formulaire servi `opens_in: 'sheet'` dans un panneau, à la hauteur qu'il sert (décision 2026-12-08-bloc-avis-toujours). */
  onOpenForm?: (link: string) => void;
  /** Avant d'ouvrir un autre écran : un panneau se ferme d'abord, l'écran ne s'ouvre pas derrière lui (décision web
   *  2026-12-13-invitation-recue-en-panneau). */
  onLeave?: () => void;
}) {
  // La page d'un membre ouverte dans un panneau (`/members/{id}` marqué `opens_in: 'sheet'`, décision web
  // 2026-12-12-profil-en-panneau).
  const [memberSheet, setMemberSheet] = useState<{ id: string; title: string } | null>(null);
  // Une liste servie `opens_in: 'sheet'` (« Avis » de la page d'une réservation, décision web
  // 2026-12-18-page-reservation-avis) : dans un panneau, avec ses filtres déjà choisis.
  const [listSheet, setListSheet] = useState<{ list: string; filter: Record<string, string> } | null>(null);
  // Les liens montrés qui ouvrent un groupe : un titre au-dessus quand le groupe change.
  const groupStarts = grouped ? firstOfGroups(items.filter((item) => menuHref(item) !== null || item.info === true)) : new Set<string>();
  // Le premier groupe garde son air ; les suivants s'écartent davantage du précédent (« augmenter l'espace entre espace
  // client et espace annonceur », décision web 2026-12-18-reserves-app-espaces-et-galerie).
  const firstGroup = groupStarts.values().next().value ?? null;

  return (
    <View style={styles.links}>
      {items.map((item) => {
        const href = menuHref(item);

        // Une ligne `info` montre sans ouvrir ; un autre lien sans cible connue est ignoré.
        if (href === null && item.info !== true) {
          return null;
        }
        const group = groupStarts.has(item.key) && item.group ? item.group : null;
        // Une liste avec ses filtres déjà choisis (les membres d'un partenaire, décision
        // 2026-12-05-page-partenaire-membres-historique-statistiques) : les filtres d'abord, puis la liste.
        const filter = isName(item.list) && item.filter ? item.filter : null;
        const sheetForm = item.opens_in === 'sheet' && onOpenForm ? sheetFormLink(item) : null;
        // Un sous-menu servi en panneau (décision 2026-12-07-statistiques-en-panneau).
        const onOpen =
          item.opens_in === 'sheet' && memberIdOf(item.link) !== null
            ? () => setMemberSheet({ id: memberIdOf(item.link) as string, title: item.label })
            : sheetForm !== null && onOpenForm
              ? () => onOpenForm(sheetForm)
              : item.opens_in === 'sheet' && isName(item.menu) && onOpenSheet
                ? () => onOpenSheet(item.menu as string)
                : item.opens_in === 'sheet' && isName(item.list)
                  ? () => setListSheet({ list: item.list as string, filter: item.filter ?? {} })
                  : undefined;
        const setFilters = filter && isName(item.list) ? () => setFilterValues(item.list as string, filter) : undefined;
        // Vers un autre écran : le panneau qui contient ces lignes se ferme d'abord.
        const leave = onOpen === undefined ? onLeave : undefined;

        const link = (
          <ProfileMenuLink
            key={item.key}
            href={href}
            onBeforeOpen={setFilters || leave ? () => { setFilters?.(); leave?.(); } : undefined}
            onOpen={onOpen}
            label={item.label}
            icon={item.icon ?? null}
            description={item.description ?? null}
            destructive={item.destructive === true}
            testID={`profile-link-${item.key}`}
          />
        );

        return group === null ? (
          link
        ) : (
          <Fragment key={item.key}>
            <ThemedText type="smallBold" themeColor="textSecondary" style={[styles.groupTitle, item.key !== firstGroup && styles.nextGroupTitle]} testID={`profile-group-${group.key}`}>
              {group.label}
            </ThemedText>
            {link}
          </Fragment>
        );
      })}
      <MemberSheet member={memberSheet} onClose={() => setMemberSheet(null)} />
      {listSheet && (
        <ListSheet visible list={listSheet.list} filter={listSheet.filter} onClose={() => setListSheet(null)} onDone={() => setListSheet(null)} testID="profile-link-list-sheet" />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  links: { gap: Spacing.two },
  // Un peu plus d'air au-dessus d'un titre de groupe que entre deux liens.
  groupTitle: { marginTop: Spacing.two },
  // Entre deux groupes, plus d'air encore.
  nextGroupTitle: { marginTop: Spacing.four },
});
