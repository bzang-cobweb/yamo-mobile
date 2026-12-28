import type { Href } from 'expo-router';
import { Fragment, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ListSheet } from '@/features/list/components/ListSheet';
import { formSheetLink, openServed, resolveServed, type ServedTarget } from '@/shared/navigation/served';
import { setFilterValues } from '@/features/list/utils/filters';
import { MemberSheet } from '@/features/offer/components/MemberSheet';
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

/**
 * Une ligne de menu, en cible servie (contrat web 2026-12-19-ouverture-servie-partout) : l'ancien `page: true` d'un
 * formulaire vaut `opens_in: page`.
 */
export function menuTarget({ form, list, menu, link, record, params, opens_in, page }: ProfileMenuItem): ServedTarget {
  return { form: form ?? null, list: list ?? null, menu: menu ?? null, link: link ?? null, record: record ?? null, params: params ?? null, opens_in: opens_in ?? (form && page === true ? 'page' : null) };
}

/** Route ouverte par un lien du menu : un écran, son formulaire, sa liste ou son sous-menu. */
export function menuHref({ form, list, menu, link, record, params, opens_in }: ProfileMenuItem): Href | null {
  // Un formulaire servi en lien (`/forms/x?record=1`) : comme un formulaire nommé, ci-dessous.
  const served = isName(link) ? resolveServed({ link }) : null;
  if (served?.kind === 'form') {
    return menuHref({ key: '', label: '', form: served.form, record: served.record, params: served.params, opens_in: served.page ? 'page' : opens_in });
  }
  // Un écran servi tel quel, une notification (décision 2026-12-05-page-partenaire).
  if (isName(link)) {
    return link as Href;
  }

  // Un formulaire, en page sans indication, en modale s'il le dit (décision web 2026-12-19-sans-indication-une-page),
  // avec son enregistrement et ses paramètres.
  if (isName(form)) {
    const query = { ...(params ?? {}), form, ...(isName(record) ? { record } : {}) };

    return { pathname: opens_in === 'modal' ? '/forms/[form]' : '/forms/page/[form]', params: query };
  }

  if (isName(menu)) {
    return { pathname: '/pages/[page]', params: { page: menu } };
  }

  return isName(list) ? { pathname: '/lists/[list]', params: { list } } : null;
}

/** Les liens d'un menu du profil, dans l'ordre servi, chacun avec son icône (décision 2026-11-27-menu-profil-icones-sous-menus). */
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
  const [memberSheet, setMemberSheet] = useState<{ id: string; title: string; booking?: string } | null>(null);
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
        // En panneau, quand le serveur le dit (contrat web 2026-12-19-ouverture-servie-partout) : un profil (décision web
        // 2026-12-12-profil-en-panneau), un formulaire (décision 2026-12-08-bloc-avis-toujours), une page servie (décision
        // 2026-12-07-statistiques-en-panneau), une liste et ses filtres (décision web 2026-12-18-page-reservation-avis) ; dans
        // le panneau de cet écran s'il en a un, sinon dans celui de la racine.
        const onOpen =
          item.opens_in === 'sheet'
            ? () =>
                openServed(
                  { link: item.link ?? null, form: item.form ?? null, record: item.record ?? null, params: item.params ?? null, menu: item.menu ?? null, list: item.list ?? null, filter: item.filter ?? null, opens_in: 'sheet' },
                  {
                    sheet: (target) => {
                      if (target.kind === 'member') {
                        setMemberSheet({ id: target.id, title: item.label, booking: target.booking });
                      } else if (target.kind === 'form' && onOpenForm) {
                        onOpenForm(formSheetLink(target));
                      } else if (target.kind === 'page' && onOpenSheet) {
                        onOpenSheet(target.page);
                      } else if (target.kind === 'list') {
                        setListSheet({ list: target.list, filter: target.filter });
                      } else {
                        return false;
                      }

                      return true;
                    },
                  },
                )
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
            descriptionFull={item.description_full === true}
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
