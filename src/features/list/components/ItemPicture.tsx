import { SymbolView } from 'expo-symbols';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { ActionIcon, type ServedAction } from '@/shared/components/ActionIcon';
import { ItemPhoto } from '@/shared/components/ItemPhoto';
import { STATUS_ON_IMAGE, STATUS_ON_IMAGE_LEFT, StatusTag, type StatusTagValue } from '@/shared/components/StatusTag';
import { Spacing } from '@/shared/theme/theme';

import type { ListItem } from '../types';
import { FavoriteHeart } from './FavoriteHeart';

/**
 * La photo d'un item, et son cœur de favori en haut à droite quand l'API en sert un
 * (décision 2026-11-19-contrat-vedette-favoris) ; la pastille de statut `tag` quand elle est
 * servie : à la place du cœur sans cœur (décision 2026-11-21-statut-a-la-place-du-coeur), en haut
 * à gauche avec un cœur ou `tagLeft` (décision 2026-11-21-reservations-statut-coeur) ; une croix qui retire l'item, à
 * la place du cœur, quand son retrait est servi sur la photo (décision 2026-11-27-listes-de-favoris).
 */
export function ItemPicture({
  item,
  tag = null,
  tagLeft = false,
  placeholder = false,
  remove,
  badge = null,
  menuTopRight = tagLeft,
  testID,
}: {
  item: Pick<ListItem, 'image' | 'favorite' | 'image_fit'> & Partial<Pick<ListItem, 'delete'>>;
  /** La croix sur la photo (`delete.on_image`, « Récemment consultés », décision 2026-11-27-listes-de-favoris) : le retrait
   *  de l'item, une action servie que l'icône commune exécute (décision web 2026-12-15-composant-icone-action). */
  remove?: ServedAction | null;
  tag?: StatusTagValue | null;
  /** La pastille en haut à gauche (le haut à droite porte le menu de la carte, décision 2026-11-21-menu-en-haut-a-droite). */
  tagLeft?: boolean;
  placeholder?: boolean;
  /** Le rond vert des non lus, flottant en haut à droite de la photo si ce coin est libre, sinon en bas à droite (décisions
   * web 2026-12-12-non-lus-flottant-partout et 2026-12-12-statut-a-gauche-non-lus-a-droite). */
  badge?: ReactNode;
  /** Le menu de la carte occupe le haut à droite ; par défaut, avec `tagLeft` (une carte à menu sans entrée ne l'occupe pas). */
  menuTopRight?: boolean;
  testID: string;
}) {
  // Une croix qui retire l'item aussitôt : en haut à droite, ou en haut à gauche quand le cœur est servi aussi
  // (« Récemment consultés », décision web 2026-12-18-recents-croix-et-coeur).
  const cross = item.delete?.on_image && remove ? remove : null;
  const crossLeft = Boolean(cross && item.favorite);

  // Le haut à droite : le cœur, la croix, le menu de la carte ou le statut (sauf à gauche).
  const tagOnLeft = tagLeft || Boolean(item.favorite) || tag?.position === 'left';
  const topRightFree = !item.favorite && !cross && !menuTopRight && (!tag || tagOnLeft);

  if (!item.favorite && !tag && !cross && !badge) {
    return <ItemPhoto uri={item.image} placeholder={placeholder} contain={item.image_fit === 'contain'} testID={`${testID}-photo`} />;
  }

  return (
    <View style={styles.wrap} testID={`${testID}-picture`}>
      <ItemPhoto uri={item.image} placeholder contain={item.image_fit === 'contain'} testID={`${testID}-photo`} />
      {item.favorite && <FavoriteHeart favorite={item.favorite} testID={`${testID}-favorite`} />}
      {cross && (
        <ActionIcon action={cross} hitSlop={Spacing.two} style={({ pressed }) => [styles.cross, crossLeft && styles.crossLeft, pressed && styles.pressed]} testID={`${testID}-remove`}>
          <SymbolView name={{ ios: 'xmark', android: 'close', web: 'close' }} size={14} tintColor="#000000" />
        </ActionIcon>
      )}
      {tag && <StatusTag tag={tag} style={tagOnLeft ? STATUS_ON_IMAGE_LEFT : STATUS_ON_IMAGE} testID={`${testID}-status`} />}
      {/* Le rond vert en haut à droite quand ce coin est libre (ni cœur, ni croix, ni menu, ni statut) ; sinon en bas à
          droite (décision web 2026-12-12-statut-a-gauche-non-lus-a-droite). */}
      {badge && <View style={topRightFree ? styles.badgeTop : styles.badge}>{badge}</View>}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'relative' },
  badge: { position: 'absolute', bottom: Spacing.two, right: Spacing.two },
  badgeTop: { position: 'absolute', top: Spacing.two, right: Spacing.two },
  // Une pastille blanche ronde, lisible sur n'importe quelle photo, à la place du cœur.
  cross: {
    position: 'absolute',
    top: Spacing.two,
    right: Spacing.two,
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#ffffff',
    shadowColor: '#000000',
    shadowOpacity: 0.3,
    shadowRadius: 3,
    shadowOffset: { width: 0, height: 1 },
    elevation: 2,
  },
  // Avec le cœur à droite : la croix en haut à gauche.
  crossLeft: { right: undefined, left: Spacing.two },
  pressed: { opacity: 0.7 },
});
