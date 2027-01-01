import { Image } from 'expo-image';
import { SymbolView } from 'expo-symbols';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Avatar } from '@/features/auth/components/Avatar';
import { profileSubmission } from '@/features/auth/services/ProfileFormService';
import { ERROR_COLOR } from '@/features/form/components/FieldShell';
import { ActionIcon, deleteAction, useServedAction } from '@/shared/components/ActionIcon';
import { CARD_BODY, CARD_COMPACT_BODY, CARD_COMPACT_STARS, CARD_COMPACT_TEXT, CARD_GAP, CARD_PADDING } from '@/shared/components/List';
import { ReviewIcon } from '@/shared/components/ReviewIcon';
import { ReviewReply } from '@/shared/components/ReviewReply';
import { Stars } from '@/shared/components/Stars';
import { StatusTag, TONE_COLORS } from '@/shared/components/StatusTag';
import { DropdownMenu } from '@/shared/components/DropdownMenu';
import { useI18n } from '@/shared/i18n/I18nContext';
import { ThemedText } from '@/shared/theme/components/themed-text';
import { useTheme } from '@/shared/theme/hooks/use-theme';
import { openServed } from '@/shared/navigation/served';
import { Spacing } from '@/shared/theme/theme';
import { ViewsCount } from '@/shared/components/ViewsCount';

import { ITEM_LINK } from '../services/ListService';
import type { ListItem, ListItemAction } from '../types';
import { ItemActionButtons } from './ItemActionButtons';
import { ItemPicture } from './ItemPicture';
import { ItemReviews } from './ItemReviews';

/** Le côté d'une image à gauche du texte, en points : celui d'un logo de la page « Partenaires ». */
const SIDE_IMAGE = 72;
/** Une personne en petit, devant son nom (une carte de « Messages »). */
const INLINE_AVATAR = 32;

type Props = {
  item: ListItem;
  /** Toutes les actions dans un menu « ⋮ » (« Mes logements », décision 2026-11-21-actions-en-menu). */
  menu?: boolean;
  /** Le menu de cette carte est ouvert. */
  open?: boolean;
  /** Ouvre (l'identifiant de la carte) ou ferme (`null`) le menu. */
  onMenuChange?: (id: string | null) => void;
  /** Ferme un menu ouvert ailleurs : vrai s'il y en avait un (le toucher ne fait alors rien d'autre). */
  onCloseMenu?: () => boolean;
  /** Un bouton de la carte (« Accepter », « Refuser »…). */
  onAction: (action: ListItemAction) => void;
  /** Chaque bouton de la carte sur toute la ligne (le panneau du jour du calendrier). */
  fullWidthActions?: boolean;
  /**
   * Une carte d'une liste à plusieurs colonnes (« Mes favoris », comme l'accueil, décision
   * 2026-12-01-cartes-en-colonnes-alignees) : la place de la photo réservée même sans photo, et la carte de la hauteur
   * de sa ligne.
   */
  grid?: boolean;
  /** Le préfixe des identifiants de test. */
  testID?: string;
};

/**
 * La carte d'un item de liste, décrite par l'API, la même partout (décision 2026-11-22-carte-liste-partagee) : les
 * listes du profil (« Mes logements », « Mes réservations », les demandes reçues…) et le panneau du jour du
 * calendrier d'un logement. Photo, statut, titre, texte, message, date, note, compteurs, boutons, menu, retrait :
 * chacun seulement s'il est servi.
 */
export function ListItemCard({ item, menu = false, open = false, onMenuChange, onCloseMenu, onAction, fullWidthActions = false, grid = false, testID: prefix = 'profile-list' }: Props) {
  const { t, locale } = useI18n();
  const theme = useTheme();
  // La largeur de la pastille flottante en haut à droite : réservée à droite du nom, pour qu'un long nom passe à la
  // ligne au lieu d'être caché (décision web 2026-12-14-pastille-flottante-place).
  const [floatingWidth, setFloatingWidth] = useState(0);
  const close = () => onCloseMenu?.() ?? false;

  const edit = item.edit;
  // Le toucher de la carte exécute l'action servie (ranger l'offre dans cette liste, décision
  // 2026-12-01-panneau-favoris-servi), sinon ouvre son formulaire ou son écran.
  const tap = item.tap ?? null;
  // L'écran de l'app que l'item désigne (« /offers/12 », décision 2026-11-19-contrat-vedette-favoris).
  const link = item.link && ITEM_LINK.test(item.link) ? item.link : null;
  // Un retrait servi : un formulaire, ou un envoi que l'app sait faire (décision web 2026-12-15-composant-icone-action).
  const removable = item.delete !== null && (Boolean(item.delete.form) || profileSubmission(item.delete) !== null);
  // Le geste commun des actions servies : la croix, la corbeille et l'entrée du menu en passent toutes par lui.
  const runAction = useServedAction();
  // Le retrait en croix sur la photo, sans bouton dessous (« Récemment consultés », décision 2026-11-27-listes-de-favoris) ;
  // la photo à gauche aussi (les offres d'un pack, une par ligne, décision web 2026-12-15-selecteur-dans-le-panneau).
  const removeOnImage = removable && Boolean(item.delete?.on_image);
  const imageRemove = removeOnImage && item.delete ? deleteAction(item.delete, true) : null;
  // Le statut sur la photo quand l'API le demande ; avec un cœur, en haut à gauche (décision 2026-11-21-reservations-statut-coeur).
  // L'image en petit à gauche du texte, comme la page « Partenaires » (décision 2026-11-24-mes-partenaires-comme-partenaires).
  // Sans image, sa place reste réservée, vide : les textes restent alignés (décision 2026-11-24-mes-partenaires-comme-partenaires).
  // Une personne (« avatar ») se place comme une image à gauche, ronde (décision 2026-12-05-membres-initiales).
  const avatar = item.image_layout === 'avatar';
  // Une personne en petit, devant son nom, la date au bout de la ligne (une carte de « Messages », décision
  // 2026-12-09-cartes-messages-avatar) : son image n'est pas une photo de carte.
  const inlineAvatar = item.image_layout === 'avatar_inline';
  const side = item.image_layout === 'side' || avatar;
  // La photo en haut, ou sa place réservée dans une grille : la carte se dispose comme avec une photo.
  const hasPhoto = !inlineAvatar && (Boolean(item.image) || (grid && !side));
  // Dans une grille, le texte compact de l'accueil (décision 2026-12-01-cartes-en-colonnes-alignees).
  const compactText = grid ? CARD_COMPACT_TEXT : undefined;
  const tagOnImage = Boolean(item.tag?.on_image && hasPhoto && !side);
  const counters = item.counters?.length ? item.counters : item.counter ? [item.counter] : [];
  // Le titre en lien vers son propre écran (le membre d'une demande), le reste de la carte gardant le sien
  // (décision 2026-11-21-demandes-lien-membre).
  const titleLink = item.title_link && ITEM_LINK.test(item.title_link) ? item.title_link : null;
  // En gras, à la taille de l'accueil ; en lien, dans la couleur des liens (décision 2026-11-22-cartes-titre-gras).
  // La date de la dernière notification (décision 2026-11-22-demandes-date-derniere-notification).
  // Dite en temps relatif par le serveur (décision 2026-11-25-dates-formatees-serveur).
  const dateText = item.date_text ?? null;
  // Le sous-titre en lien (le titre saisi d'une offre dans « Mes réservations », décision 2026-11-22-reservations-lien-offre).
  const subtitleLink = item.subtitle_link && ITEM_LINK.test(item.subtitle_link) ? item.subtitle_link : null;
  const itemSubtitle = !item.subtitle ? null : subtitleLink ? (
    <ThemedText
      type="small"
      accessibilityRole="link"
      onPress={() => close() || openServed({ link: subtitleLink, opens_in: item.link_opens_in ?? null })}
      style={[styles.subtitleLink, { color: theme.primary }]}
      testID={`${prefix}-subtitle-link-${item.id}`}>
      {item.subtitle}
    </ThemedText>
  ) : (
    // Coupé à `subtitle_lines` lignes quand l'API le demande (décision 2026-11-24-mes-partenaires-cartes).
    <ThemedText type="small" themeColor="textSecondary" numberOfLines={item.subtitle_lines ?? undefined} style={compactText} testID={`${prefix}-subtitle-${item.id}`}>
      {item.subtitle}
    </ThemedText>
  );
  const itemTitle = titleLink ? (
    <ThemedText
      type="smallBold"
      accessibilityRole="link"
      onPress={() => close() || openServed({ link: titleLink, opens_in: item.link_opens_in ?? null })}
      // Le lien sur le texte seul, pas sur toute la ligne (décision 2026-11-22-liens-sur-le-texte).
      style={[styles.subtitleLink, { color: theme.primary }]}
      testID={`${prefix}-title-link-${item.id}`}>
      {item.title}
    </ThemedText>
  ) : (
    <ThemedText type="smallBold" style={compactText} testID={`${prefix}-title-${item.id}`}>
      {item.title}
    </ThemedText>
  );
  // Le message cité et, à sa droite, le nombre de notifications non lues en pastille (décision
  // 2026-11-22-demandes-pastille-nombre-message) ; sur une carte de « Messages », la pastille flotte en haut à droite de
  // la carte (décision web 2026-12-09-non-lus-en-haut-a-droite).
  const unreadCount = item.unread_count ?? 0;
  const unreadBadge =
    unreadCount > 0 ? (
      <View accessible accessibilityLabel={t('notifications.unreadCount', { count: unreadCount })} testID={`${prefix}-unread-${item.id}`}>
        {/* Vert franc, chiffre en blanc (décision 2026-11-22-demandes-pastille-vert-franc). */}
        <View style={[styles.unreadPill, { backgroundColor: TONE_COLORS.success }]}>
          <ThemedText type="smallBold" style={{ color: '#ffffff' }}>
            {unreadCount}
          </ThemedText>
        </View>
      </View>
    ) : null;
  // Une photo en tête : ses coins du haut portent le statut, le cœur ou le menu ; le rond va en bas à droite de la photo.
  const unreadOnPhoto = hasPhoto && !side;
  const messageRow =
    item.quote ? (
      <View style={styles.messageRow}>
        <View style={styles.messageText}>
          {/* Le message, simplement en italique et en gris, sur une ligne (décisions 2026-11-22-demandes-message-italique et 2026-11-22-demandes-message-gris). */}
          {item.quote && (
            <ThemedText type="small" themeColor="textSecondary" numberOfLines={1} ellipsizeMode="tail" style={styles.message} testID={`${prefix}-quote-${item.id}`}>
              {item.quote}
            </ThemedText>
          )}
        </View>
      </View>
    ) : null;
  const titleRow = inlineAvatar ? (
    <View style={styles.inlineHeader} testID={`${prefix}-item-${item.id}-inline-header`}>
      <View testID={`${prefix}-item-${item.id}-avatar`}>
        <Avatar user={{ initials: item.initials ?? '', avatar_url: item.image ?? null }} size={INLINE_AVATAR} />
      </View>
      {/* La date sous le nom, à côté de la photo (décision 2026-12-09-cartes-messages-avatar). */}
      <View style={styles.inlineTitle}>
        {itemTitle}
        {dateText && (
          // Plus petite que le nom (décision 2026-12-09-cartes-messages-expediteur).
          <ThemedText type="small" themeColor="textSecondary" style={styles.inlineDate} testID={`${prefix}-date-${item.id}`}>
            {dateText}
          </ThemedText>
        )}
      </View>
      {item.quote_action && <ReviewIcon action={item.quote_action} testID={`${prefix}-flag-${item.id}`} />}
    </View>
  ) : (
    itemTitle
  );
  const offerLine = item.line ? (
    <ThemedText type="small" themeColor="textSecondary" testID={`${prefix}-line-${item.id}`}>
      {item.line}
    </ThemedText>
  ) : null;
  // Un avis, disposé comme sur la fiche : le prénom, « ★★★★☆ · 18 nov. 2026 », le commentaire (décision
  // 2026-11-25-liste-avis-generique).
  const reviewBody =
    item.layout !== 'review' ? null : (
            <View style={styles.body} testID={`${prefix}-body-${item.id}`}>
              {/* L'auteur comme sur « Messages » : sa photo ou l'icône, son nom, la date dessous (« Avis sur vous », décision
                  web 2026-12-10-avis-auteur-comme-messages) ; sinon le titre seul. */}
              {titleRow}
              {/* Sous le titre de l'offre, en gris, le titre saisi (décision web 2026-12-10-avis-titre-compose) : sous le
                  titre ; sous la ligne en gras quand le titre est l'auteur. */}
              {!inlineAvatar && offerLine}
              {/* Sous le titre, la ligne mise en avant : « Séjour du … au … » (« Vos avis », décision web
                  2026-12-10-vos-avis-carte). */}
              {item.highlight && (
                <ThemedText type="smallBold" testID={`${prefix}-highlight-${item.id}`}>
                  {item.highlight}
                </ThemedText>
              )}
              {inlineAvatar && offerLine}
              <View style={styles.reviewMeta}>
                {item.rating && (
                  <View
                    accessible
                    accessibilityLabel={t('form.ratingValue', { value: String(item.rating.average) })}
                    testID={`${prefix}-item-${item.id}-rating`}>
                    <Stars value={item.rating.average} emptyColor={`${theme.textSecondary}66`} />
                  </View>
                )}
                {/* La note en chiffre après les étoiles, « (4,5) », quand le serveur la demande (`show_value`, décision web
                    2026-12-19-avis-note-toujours) ; d'un serveur plus ancien, dans une carte d'avis encadrée seulement. */}
                {item.rating && (item.rating.show_value ?? item.framed === true) && (
                  <ThemedText type="small" testID={`${prefix}-item-${item.id}-rating-value`}>
                    ({item.rating.average.toLocaleString(locale, { maximumFractionDigits: 1 })})
                  </ThemedText>
                )}
                {/* La date formatée par le serveur, la même que sur la fiche (décision 2026-11-25-dates-formatees-serveur). */}
                {item.detail && (
                  // Dans la largeur de la carte : la ligne passe dessous au besoin, sans déborder (« Avis sur vous »).
                  <ThemedText type="small" themeColor="textSecondary" style={styles.reviewDetail} testID={`${prefix}-detail-${item.id}`}>
                    {item.rating ? `· ${item.detail}` : item.detail}
                  </ThemedText>
                )}
              </View>
              {item.subtitle && (
                <ThemedText type="small" testID={`${prefix}-subtitle-${item.id}`}>
                  {item.subtitle}
                </ThemedText>
              )}
              {/* Le texte servi en citation, en italique et en gris, sur une ligne comme un message, ou en entier si le serveur le demande (« Vos avis », « Avis sur
                  vous », décisions web 2026-12-10-avis-italique et 2026-12-10-avis-une-ligne) ; la carte ouvre la réservation. */}
              {item.quote && (
                <ThemedText type="small" themeColor="textSecondary" numberOfLines={item.quote_full ? undefined : 1} ellipsizeMode="tail" style={styles.message} testID={`${prefix}-quote-${item.id}`}>
                  {item.quote}
                </ThemedText>
              )}
              {item.reply && <ReviewReply reply={item.reply} testID={`${prefix}-reply-${item.id}`} />}
            </View>
    );
  // La date de la dernière notification, après le message, alignée à droite (décision 2026-11-22-demandes-date-apres-message) ;
  // avec une personne en petit, sous son nom.
  const dateRow = dateText && !inlineAvatar ? (
    <ThemedText type="small" themeColor="textSecondary" style={styles.dateRow} testID={`${prefix}-date-${item.id}`}>
      {dateText}
    </ThemedText>
  ) : null;
  // Un compteur avec un ton : une pastille de cette couleur, pour information, sans lien (« 2 demandes en
  // attente », orange) : sur la photo, à la place du statut, qui revient quand il n’y en a plus ; sans photo, à côté
  // du statut. Les autres compteurs restent des liens, en bas de la carte (décisions
  // 2026-11-21-pastille-sur-la-photo et 2026-11-21-pastille-sans-lien).
  const tonedCounter = counters.find((counter) => counter.tone && !counter.at_bottom) ?? null;
  // Un compteur coloré servi « en bas » : avec les autres, en bas de la carte, et le statut reste sur la photo (décision
  // 2026-12-02-demandes-en-bas-de-carte).
  const bottomTagged = counters.filter((counter) => counter.tone && counter.at_bottom);
  const tonedTag = tonedCounter ? { label: tonedCounter.label, tone: tonedCounter.tone ?? 'neutral' } : null;
  const pictureTag = tonedTag && hasPhoto ? tonedTag : tagOnImage ? item.tag : null;
  // Sans photo : le statut et la pastille d'un compteur sur une ligne, au-dessus du titre (décision
  // 2026-11-21-demandes-pastille-non-lues-total).
  // Le statut à droite du titre, centré en hauteur, quand l'API le demande, sur une carte sans photo (décision
  // 2026-12-07-calendrier-statut-a-droite).
  const tagRight = item.tag?.position === 'right' && !tagOnImage && !hasPhoto && !side ? item.tag : null;
  // Le statut flottant en haut à droite de la carte, quand l'API le demande (la pastille « Administrateur » d'un membre,
  // décision web 2026-12-13-pastille-en-haut-a-droite).
  const tagFloating = item.tag?.position === 'top_right' && !tagOnImage ? item.tag : null;
  // Le statut en bas du texte, sous la dernière ligne (la pastille « Administrateur » d'un membre, décision web
  // 2026-12-14-pastille-administrateur-en-bas).
  const tagBottom = item.tag?.position === 'bottom' && !tagOnImage ? item.tag : null;
  // À côté d'une image, le statut juste au-dessus du nom, dans la colonne du texte (« Mes partenaires », décision web
  // 2026-12-16-mes-partenaires-pastille-avant-le-nom).
  const tagAbove = item.tag?.position === 'above' && !tagOnImage && side ? item.tag : null;
  const plainTag = item.tag && !tagOnImage && !tagRight && !tagFloating && !tagBottom && !tagAbove ? item.tag : null;
  const badge = tonedTag && (!hasPhoto || side) ? tonedTag : null;
  // Une deuxième pastille servie, à côté du statut (l'affichage d'une offre ou d'un partenaire, décision
  // 2026-12-05-deux-pastilles) ; sur une carte à photo, dans cette ligne au-dessus du titre.
  // Le statut en bas : la seconde pastille l'y suit (« Mes partenaires », décision web 2026-12-14-mes-partenaires-statut-sous-le-nom).
  // Au-dessus du nom, de même.
  const secondTag = tagBottom || tagAbove ? null : (item.second_tag ?? null);
  const secondTagBottom = tagBottom ? (item.second_tag ?? null) : null;
  const secondTagAbove = tagAbove ? (item.second_tag ?? null) : null;
  // Le texte servi avant le statut, sur sa ligne, en gras et noir (« Demande de séjour », décision
  // 2026-12-08-cartes-type-avant-statut).
  const tagText = plainTag && item.tag_text ? item.tag_text : null;
  // La place du bouton ⋮ n'est gardée que s'il paraît : une liste à menu dont la carte n'a aucune entrée (« Mes
  // partenaires ») laisse ses pastilles sur toute la ligne (décision web 2026-12-17-pastilles-sans-place-du-menu).
  const hasMenuEntries = menu && (Boolean(edit) || (item.actions ?? []).length > 0 || (removable && Boolean(item.delete)));
  const tagsRow = (plainTag || badge || secondTag) && (
    <View style={[styles.tags, side && styles.sideTags, side && hasMenuEntries && styles.besideMenu]} testID={`${prefix}-tags-${item.id}`}>
      {tagText && (
        <ThemedText type="smallBold" testID={`${prefix}-tag-text-${item.id}`}>
          {tagText}
        </ThemedText>
      )}
      {plainTag && <StatusTag tag={plainTag} testID={`${prefix}-tag-${item.id}`} />}
      {secondTag && <StatusTag tag={secondTag} testID={`${prefix}-second-tag-${item.id}`} />}
      {badge && <StatusTag tag={badge} testID={`${prefix}-badge-${item.id}`} />}
    </View>
  );
  const plainCounters = counters.filter((counter) => !counter.tone);
  // Les vues à droite des étoiles quand l'API le demande, sinon sur leur ligne (décision 2026-12-02-mes-offres-adresse-vues).
  // En pastille, avec ou sans note (décision 2026-12-02-pastilles-sans-note).
  const viewsBeside =
    item.views?.beside_rating || item.saves?.beside_rating || item.clicks?.beside_rating ? (
      <>
        {item.views?.beside_rating && <ViewsCount views={item.views} pill testID={`${prefix}-views-${item.id}`} />}
        {/* Les membres qui l'ont gardée, après les vues (décision 2026-12-02-mes-offres-avis-favoris). */}
        {item.saves?.beside_rating && <ViewsCount views={item.saves} icon="heart" pill testID={`${prefix}-saves-${item.id}`} />}
        {/* Les clics sur son lien, après les vues (décision 2026-12-03-mes-partenaires-clics). */}
        {item.clicks?.beside_rating && <ViewsCount views={item.clicks} icon="tap" pill testID={`${prefix}-clicks-${item.id}`} />}
      </>
    ) : null;
  const viewsOwnLine = item.views && !item.views.beside_rating ? item.views : null;
  // À droite des étoiles, un œil « Voir » vers son écran (la fiche de l'offre) ; les étoiles ouvrent leur panneau (les avis)
  // (décision 2026-11-27-reservations-oeil-voir).
  const viewLink = item.view_link && ITEM_LINK.test(item.view_link) ? item.view_link : null;
  const viewIcon = viewLink ? (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={`${t('list.view')} ${item.title}`}
      hitSlop={Spacing.two}
      onPress={() => close() || openServed({ link: viewLink, opens_in: item.link_opens_in ?? null })}
      style={({ pressed }) => pressed && styles.pressed}
      testID={`${prefix}-view-icon-${item.id}`}>
      <SymbolView name={{ ios: 'eye', android: 'visibility', web: 'visibility' }} tintColor={theme.text} size={20} />
    </Pressable>
  ) : null;
  const ratingPanel = item.rating_panel;
  const openRating = ratingPanel
    ? () => close() || onAction({ label: ratingPanel.label, style: 'default', confirm: null, submission: null, form: null, link: null, panel: ratingPanel.panel })
    : undefined;
  // Ses autres compteurs (« 1 notification non lue », décision 2026-11-21-compteur-non-lues), pour information : sans lien,
  // sur un vert doux (décision 2026-11-22-compteurs-non-lus-info). En bas de la carte, à droite ; à côté d'une image, sous le
  // contenu de droite, à gauche comme lui (décision 2026-11-27-pastilles-sous-le-contenu).
  const countersRow = (plainCounters.length > 0 || bottomTagged.length > 0) && (
    <View style={[styles.counters, side && styles.sideCounters]} testID={`${prefix}-counters-${item.id}`}>
      {bottomTagged.map((counter) => (
        <StatusTag key={counter.label} tag={{ label: counter.label, tone: counter.tone ?? 'neutral' }} style={styles.bottomTag} testID={`${prefix}-bottom-tag-${item.id}`} />
      ))}
      {plainCounters.map((counter, index) => (
        <View
          key={counter.label}
          testID={index === 0 ? `${prefix}-counter-${item.id}` : `${prefix}-counter-${item.id}-${index}`}
          style={[styles.counter, { backgroundColor: SOFT_GREEN }]}>
          <ThemedText type="smallBold" style={{ color: SOFT_GREEN_TEXT }}>
            {counter.label}
          </ThemedText>
        </View>
      ))}
    </View>
  );
  // Un formulaire et un écran : « Voir » et « Éditer » (décision 2026-11-19-nuit-voir-editer-retirer).
  const both = Boolean(edit && link);
  // Toutes les actions dans un menu déroulant « Actions », quand la liste le demande (« Mes logements »,
  // décision 2026-11-21-actions-en-menu).
  // (menu : servi par la liste, `menu`.)
  const menuOpen = menu && open;
  // Sans photo ni menu : « Retirer » en icône corbeille, à droite du texte (décision 2026-11-21-corbeille-a-droite).
  const removeIcon = removable && !hasPhoto && !side && !menu && !removeOnImage;
  const stacked = isStacked();

  /**
   * En colonne, ce qui suit le contenu sur sa propre ligne, à la fin, à droite :
   * - avec une photo au-dessus, « Voir » et « Éditer », ou « Retirer » en texte (décisions 2026-11-19-nuit-retirer-sous-image
   *   et 2026-11-21-retirer-en-fin-de-carte) ;
   * - des boutons pleine largeur (le calendrier) : sous la date, ligne par ligne (décision 2026-11-22-calendrier-boutons-sous-la-date) ;
   * - des pastilles pour information (« 12 vues », « 3 membres ») sans image à côté : sous le contenu, jamais à côté ; à
   *   côté d'une image, elles sont dans la colonne de droite (décision 2026-11-27-pastilles-sous-le-contenu) ;
   */
  function isStacked(): boolean {
    if (hasPhoto && !side) {
      return true;
    }
    if (both) {
      return true;
    }
    if (removable && !removeIcon) {
      return true;
    }
    if (fullWidthActions && (item.actions?.length ?? 0) > 0) {
      return true;
    }
    // La photo à côté du nom (une réservation reçue, un message) : ses boutons sur leur propre ligne, dessous (décision
    // web 2026-12-12-boutons-sous-les-cartes-avatar).
    if (inlineAvatar && (item.actions?.length ?? 0) > 0) {
      return true;
    }
    // Plus de deux boutons : à côté du texte, ils lui prendraient toute la place ; ils passent dessous (décision
    // 2026-11-29-cartes-boutons-sous-le-texte).
    if ((item.actions?.length ?? 0) > MAX_INLINE_ACTIONS) {
      return true;
    }

    // À côté d'une image, le statut sur sa propre ligne, au-dessus de l'image et du texte (décision
    // 2026-12-03-statut-ligne-entiere).
    if (side && (tagsRow || countersRow || viewsBeside)) {
      return true;
    }

    return (plainCounters.length > 0 || bottomTagged.length > 0) && !side;
  }

  function openEdit() {
    if (edit) {
      // Là où le serveur le dit, sans indication en modale (contrat web 2026-12-19-ouverture-servie-partout).
      openServed({ form: edit.form, record: edit.record, opens_in: edit.opens_in ?? null });
    }
  }

  // Avec un menu, la carte ouvre son écran, « Éditer » restant dans le menu (décision 2026-11-22-logements-carte-vers-fiche) ;
  // sinon, le formulaire s'il y en a un.
  function openLink() {
    if (link) {
      openServed({ link, opens_in: item.opens_in ?? null });
    }
  }

  /** Le toucher de la carte : un menu ouvert se ferme seul ; sinon l'action servie, le formulaire ou l'écran. */
  function pressCard() {
    if (close()) {
      return;
    }
    if (tap) {
      onAction(tap);
    } else if (edit && !(menu && link)) {
      openEdit();
    } else {
      openLink();
    }
  }

  const removeButton = removable && !removeOnImage && item.delete && (
    <ActionIcon
      action={deleteAction(item.delete)}
      testID={`${prefix}-delete-${item.id}`}
      accessibilityLabel={`${item.delete.label} ${item.title}`}
      hitSlop={Spacing.one}
      style={({ pressed }) => [styles.delete, pressed && styles.pressed]}>
      {removeIcon ? (
        <SymbolView name={{ ios: 'trash', android: 'delete', web: 'delete' }} size={18} tintColor={ERROR_COLOR} />
      ) : (
        <ThemedText type="small" style={styles.error}>
          {item.delete.label}
        </ThemedText>
      )}
    </ActionIcon>
  );

  // Les entrées du menu « Actions » : Éditer, les boutons de la carte, Retirer (en rouge). Plus de « Voir » : avec
  // un menu, toucher la carte ouvre son écran (décision 2026-11-22-logements-carte-vers-fiche).
  const menuEntries = menu
    ? [
        ...(edit ? [{ key: 'edit', label: t('list.edit'), danger: false, onPress: openEdit }] : []),
        ...(item.actions ?? []).map((action, index) => ({ key: `action-${index}`, label: action.label, danger: action.style === 'destructive', onPress: () => onAction(action) })),
        ...(removable && item.delete ? [{ key: 'delete', label: item.delete.label, danger: true, onPress: () => item.delete && runAction(deleteAction(item.delete)) }] : []),
      ]
    : [];

  // Mise en avant par le serveur : la bordure et un fond léger de son ton (décision 2026-12-14-carte-mise-en-avant).
  const emphasis = item.emphasis ? (TONE_COLORS[item.emphasis] ?? null) : null;

  return (
    <View
      style={[styles.row, stacked && styles.stacked, grid && styles.gridRow, item.layout === 'review' && item.framed !== true && styles.reviewRow, { borderColor: theme.backgroundSelected }, emphasis && { borderColor: emphasis, borderWidth: 2, backgroundColor: `${emphasis}14` }]}
      testID={`${prefix}-row-${item.id}`}>
      {removeIcon ? (
        // Le texte, et la corbeille à sa droite (décision 2026-11-21-corbeille-a-droite).
        <View style={styles.head}>
          <Pressable
            testID={`${prefix}-item-${item.id}`}
            accessibilityRole={tap ? 'button' : edit || link ? 'link' : undefined}
            // Sans rien à ouvrir, pas un seul bloc pour le lecteur d'écran : le drapeau y serait inatteignable.
            accessible={Boolean(tap || edit || link)}
            disabled={!tap && !edit && !link}
            onPress={pressCard}
            style={({ pressed }) => [styles.itemText, pressed && styles.pressed]}>
            {/* La photo de l'item, s'il en a une, au-dessus du titre ; son cœur de favori. */}
            {/* La photo ; la pastille du statut dessus, à la place du cœur, quand l'API le demande et qu'il y a
                une photo (décision 2026-11-21-statut-a-la-place-du-coeur), sinon sous la photo ; à sa place, la pastille
                des demandes en attente, sans lien (décisions 2026-11-21-pastille-sur-la-photo et 2026-11-21-pastille-sans-lien). */}
            <ItemPicture item={item} tag={pictureTag} tagLeft={menu} placeholder={grid} remove={imageRemove} badge={unreadOnPhoto ? unreadBadge : null} menuTopRight={menu && menuEntries.length > 0} testID={`${prefix}-item-${item.id}`} />
            {/* Sous la photo, une zone en retrait (décision 2026-11-22-cartes-espace-sous-photo). */}
            {reviewBody ?? (
            <View style={hasPhoto ? [CARD_BODY, grid && CARD_COMPACT_BODY] : styles.body} testID={`${prefix}-body-${item.id}`}>
              {tagsRow}
              {titleRow}
              {itemSubtitle}
              {/* Sur sa ligne, sous le sous-titre, en gris comme lui : le type de demande et les dates (décision 2026-11-22-reservations-ligne-dates). */}
              {item.detail && (
                <ThemedText type="small" themeColor="textSecondary" testID={`${prefix}-detail-${item.id}`}>
                  {item.detail}
                </ThemedText>
              )}
              {/* Ses vues : un œil suivi du nombre (décision 2026-11-25-vues-oeil). */}
              {viewsOwnLine && <ViewsCount views={viewsOwnLine} testID={`${prefix}-views-${item.id}`} />}
              {/* Le message, après le texte (décision 2026-11-22-demandes-message-apres-texte). */}
              {messageRow}
              {dateRow}
              {/* La note et la phrase mise en avant, quand l'API les sert. */}
              <ItemReviews item={item} testID={`${prefix}-item-${item.id}`} trailing={viewIcon || viewsBeside ? <>{viewsBeside}{viewIcon}</> : null} onRatingPress={openRating} textStyle={compactText} starSize={grid ? CARD_COMPACT_STARS : undefined} />
            </View>
            )}
          </Pressable>
          {removeButton}
        </View>
      ) : (
        <>
        {/* À côté d'une image : le statut seul sur la première ligne, sur toute la largeur jusqu'au menu ⋮ qui flotte à
            droite ; un libellé long (« En ligne jusqu'au … », traduit) y tient (décision 2026-12-03-statut-ligne-entiere). */}
        {side && tagsRow}
        <Pressable
          testID={`${prefix}-item-${item.id}`}
          accessibilityRole={tap ? 'button' : edit || link ? 'link' : undefined}
          // Sans rien à ouvrir, pas un seul bloc pour le lecteur d'écran : le drapeau y serait inatteignable.
          accessible={Boolean(tap || edit || link)}
          disabled={!tap && !edit && !link}
          onPress={pressCard}
          style={({ pressed }) => [styles.itemText, side && styles.sideRow, menu && !hasPhoto && !side && styles.besideMenu, pressed && styles.pressed]}>
          {/* La photo de l'item, s'il en a une, au-dessus du titre ; son cœur de favori. */}
          {/* La photo ; la pastille du statut dessus, à la place du cœur, quand l'API le demande et qu'il y a
              une photo (décision 2026-11-21-statut-a-la-place-du-coeur), sinon sous la photo ; à sa place, la pastille
                des demandes en attente, sans lien (décisions 2026-11-21-pastille-sur-la-photo et 2026-11-21-pastille-sans-lien). */}
          {inlineAvatar ? null : avatar ? (
            // Sa photo ronde, sinon ses initiales dans un cercle, comme le profil.
            <View testID={`${prefix}-item-${item.id}-avatar`}>
              <Avatar user={{ initials: item.initials ?? '', avatar_url: item.image ?? null }} size={SIDE_IMAGE} />
            </View>
          ) : side && !item.image ? (
            // Sans logo : un cadre gris et une icône d'image vide, pour dire qu'il manque (décision 2026-12-03-logo-vide-icone).
            <View style={[styles.sideImage, styles.emptyImage, { borderColor: theme.backgroundSelected }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" testID={`${prefix}-item-${item.id}-side-empty`}>
              <SymbolView name={{ ios: 'photo', android: 'image', web: 'image' }} size={28} tintColor={theme.textSecondary} />
            </View>
          ) : side ? (
            // En petit, en entier, à gauche, coins arrondis, comme la page « Partenaires » ; la croix en haut à droite, quand
            // le serveur la sert sur la photo (les offres d'un pack, décision web 2026-12-15-selecteur-dans-le-panneau).
            <View>
              <Image
                source={{ uri: item.image as string }}
                style={styles.sideImage}
                contentFit={item.image_fit === 'contain' ? 'contain' : 'cover'}
                accessibilityIgnoresInvertColors
                testID={`${prefix}-item-${item.id}-side-photo`}
              />
              {imageRemove && (
                <ActionIcon action={imageRemove} testID={`${prefix}-item-${item.id}-remove`} hitSlop={Spacing.two} style={({ pressed }) => [styles.sideCross, pressed && styles.pressed]}>
                  <SymbolView name={{ ios: 'xmark', android: 'close', web: 'close' }} size={12} tintColor="#000000" />
                </ActionIcon>
              )}
            </View>
          ) : (
            <ItemPicture item={item} tag={pictureTag} tagLeft={menu} placeholder={grid} remove={imageRemove} badge={unreadOnPhoto ? unreadBadge : null} menuTopRight={menu && menuEntries.length > 0} testID={`${prefix}-item-${item.id}`} />
          )}
          {/* Sous la photo, une zone en retrait (décision 2026-11-22-cartes-espace-sous-photo) ; à côté d'une image à gauche, le reste de la ligne. */}
          {reviewBody ?? (
          <View
            style={[
              side ? styles.sideBody : hasPhoto ? [CARD_BODY, grid && CARD_COMPACT_BODY] : styles.body,
              // Une personne (« avatar ») : son nom et la ligne dessous rapprochés (décision web 2026-12-14-membres-depuis).
              avatar && styles.avatarBody,
            ]}
            testID={`${prefix}-body-${item.id}`}>
            {/* Le statut avant le titre ; à côté d'une image, sur sa propre ligne, au-dessus (décision
                2026-12-03-statut-ligne-entiere). */}
            {!side && tagsRow}
            {tagAbove && (
              <View style={styles.tagAbove} testID={`${prefix}-tag-above-${item.id}`}>
                <StatusTag tag={tagAbove} testID={`${prefix}-tag-${item.id}`} />
                {secondTagAbove && <StatusTag tag={secondTagAbove} testID={`${prefix}-second-tag-${item.id}`} />}
              </View>
            )}
            {/* Le statut à droite, sur la ligne du titre ; le sous-titre dessous sur toute la largeur (décision
                2026-12-08-statut-flottant). */}
            {tagRight ? (
              <>
                <View style={styles.tagRightRow} testID={`${prefix}-tag-right-row-${item.id}`}>
                  <View style={styles.tagRightTexts}>{titleRow}</View>
                  <StatusTag tag={tagRight} testID={`${prefix}-tag-${item.id}`} />
                </View>
                {itemSubtitle}
              </>
            ) : (
              <>
                {/* La place de la pastille flottante réservée à côté du nom seulement : la ligne dessous garde toute la
                    largeur (décision web 2026-12-14-pastille-flottante-place). */}
                {tagFloating && floatingWidth > 0 ? <View style={{ paddingRight: floatingWidth + Spacing.two }}>{titleRow}</View> : titleRow}
                {itemSubtitle}
                {tagBottom && (
                  <View style={styles.tagBottom}>
                    <StatusTag tag={tagBottom} testID={`${prefix}-tag-${item.id}`} />
                    {secondTagBottom && <StatusTag tag={secondTagBottom} testID={`${prefix}-second-tag-${item.id}`} />}
                  </View>
                )}
              </>
            )}
            {/* À côté d'une image, ses vues et ses clics sous le sous-titre (« Mes partenaires », décision
                2026-12-05-vues-clics-sous-le-slogan). */}
            {side && viewsBeside && <View style={styles.sideStatsInline} testID={`${prefix}-side-stats-${item.id}`}>{viewsBeside}</View>}
            {/* Sur sa ligne, sous le sous-titre, en gris comme lui : le type de demande et les dates (décision 2026-11-22-reservations-ligne-dates). */}
            {item.detail && (
              <ThemedText type="small" themeColor="textSecondary" testID={`${prefix}-detail-${item.id}`}>
                {item.detail}
              </ThemedText>
            )}
            {/* Ses vues : un œil suivi du nombre (décision 2026-11-25-vues-oeil). */}
            {viewsOwnLine && <ViewsCount views={viewsOwnLine} compact testID={`${prefix}-views-${item.id}`} />}
            {/* La note et la phrase mise en avant, quand l'API les sert ; avant le message : sur une réservation reçue, le type
                et les dates d'abord (« cartes réservations reçues inverser les dates et le message »). */}
            {/* À côté d'une image, les vues et les clics vont sur la ligne du bas, avec les compteurs (décision
                2026-12-03-pastilles-ligne-du-bas). */}
            <ItemReviews item={item} testID={`${prefix}-item-${item.id}`} trailing={viewIcon || (viewsBeside && !side) ? <>{!side && viewsBeside}{viewIcon}</> : null} onRatingPress={openRating} textStyle={compactText} starSize={grid ? CARD_COMPACT_STARS : undefined} />
            {/* Le message, après le texte et la phrase mise en avant (décision 2026-11-22-demandes-message-apres-texte). */}
            {messageRow}
            {dateRow}
          </View>
          )}
        </Pressable>
        </>
      )}
      {/* Ses autres compteurs, en bas de la carte ; à côté d'une image, sur une ligne sous l'image et le texte (décision
          2026-12-03-pastilles-ligne-du-bas) ; ses vues et ses clics sont sous le sous-titre (décision
          2026-12-05-vues-clics-sous-le-slogan). */}
      {!side && countersRow}
      {side && countersRow && (
        <View style={styles.sideBottom} testID={`${prefix}-side-bottom-${item.id}`}>
          {countersRow}
        </View>
      )}
      {/* Le rond vert flotte, plus sur la ligne du message : en haut à droite de la carte ; sur une photo, en bas à droite
          de la photo (décision web 2026-12-12-non-lus-flottant-partout). */}
      {unreadBadge && !unreadOnPhoto && <View style={styles.floatingUnread}>{unreadBadge}</View>}
      {tagFloating && (
        <View style={styles.floatingUnread} onLayout={(event) => setFloatingWidth(event.nativeEvent.layout.width)}>
          <StatusTag tag={tagFloating} testID={`${prefix}-tag-${item.id}`} />
        </View>
      )}
      {menu ? (
        menuEntries.length > 0 && (
          // Un seul bouton, trois petits points verticaux, flottant en haut à droite de la photo sur une pastille
          // ronde ; ouvert, ses entrées flottent dessous, par-dessus la photo (décisions 2026-11-21-actions-en-menu
          // et 2026-11-21-menu-en-haut-a-droite).
          <DropdownMenu
            entries={menuEntries.map((entry) => ({ key: entry.key, label: entry.label, danger: entry.danger, onPress: entry.onPress }))}
            open={menuOpen}
            onOpenChange={(next) => onMenuChange?.(next ? item.id : null)}
            accessibilityLabel={`${t('list.actions')} ${item.title}`}
            style={[styles.menu, side && styles.sideMenu]}
            testID={`${prefix}-menu-${item.id}`}
          />
        )
      ) : (
        <>
          <ItemActionButtons actions={item.actions ?? []} testID={`${prefix}-action-${item.id}`} onPress={onAction} fullWidth={fullWidthActions} />
          {stacked ? (
            <View style={styles.actions} testID={`${prefix}-actions-${item.id}`}>
              {both && (
                <Pressable
                  testID={`${prefix}-view-${item.id}`}
                  accessibilityRole="link"
                  accessibilityLabel={`${t('list.view')} ${item.title}`}
                  hitSlop={Spacing.one}
                  onPress={openLink}
                  style={({ pressed }) => [styles.delete, pressed && styles.pressed]}>
                  <ThemedText type="linkPrimary">{t('list.view')}</ThemedText>
                </Pressable>
              )}
              {/* « Éditer » avec « Voir » seulement : sans écran, toucher la carte ouvre le formulaire
                  (décision 2026-11-21-sans-editer-adresses). */}
              {both && (
                <Pressable
                  testID={`${prefix}-edit-${item.id}`}
                  accessibilityRole="link"
                  accessibilityLabel={`${t('list.edit')} ${item.title}`}
                  hitSlop={Spacing.one}
                  onPress={openEdit}
                  style={({ pressed }) => [styles.delete, pressed && styles.pressed]}>
                  <ThemedText type="linkPrimary">{t('list.edit')}</ThemedText>
                </Pressable>
              )}
              {!removeIcon && removeButton}
            </View>
          ) : (
            !removeIcon && removeButton
          )}
        </>
      )}
    </View>
  );
}

/** Le vert doux des compteurs d'information, et son texte (décision 2026-11-22-compteurs-non-lus-info). */
const SOFT_GREEN = '#E3F4EA';
const SOFT_GREEN_TEXT = '#2E7D4F';

/** Au-delà, les boutons d'une carte passent sous le texte (décision 2026-11-29-cartes-boutons-sous-le-texte). */
const MAX_INLINE_ACTIONS = 2;

const styles = StyleSheet.create({
  // Le titre et le sous-titre à gauche, le statut à droite, centré sur eux (décision 2026-12-07-calendrier-statut-a-droite).
  tagRightRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  tagRightTexts: { flex: 1, gap: Spacing.half },
  error: { color: ERROR_COLOR },
  reviewMeta: { flexDirection: 'row', alignItems: 'center', gap: Spacing.one },
  reviewDetail: { flexShrink: 1 },
  // Sans fond, une bordure (décision 2026-11-18-liste-bordure) ; les espacements de la carte de l'accueil : 8 de
  // marge intérieure, 4 entre les lignes (décision 2026-11-22-cartes-espacements-accueil).
  row: {
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: CARD_GAP,
    padding: CARD_PADDING,
    borderRadius: 8,
  },
  // Un item avec photo : en colonne.
  stacked: { flexDirection: 'column', alignItems: 'stretch' },
  // Dans une grille : de la hauteur de sa ligne, la carte voisine la plus haute (décision 2026-12-01-cartes-en-colonnes-alignees).
  gridRow: { flex: 1 },
  // Un avis : une ligne au-dessus seulement, sans cadre ni marge intérieure ; un peu d'air sous la ligne (décision
  // 2026-11-25-liste-avis-generique).
  reviewRow: { borderWidth: 0, borderTopWidth: 1, borderRadius: 0, padding: 0, paddingTop: Spacing.three },
  itemText: { flex: 1, gap: CARD_GAP },
  // Sans photo, le texte sans retrait.
  body: { gap: CARD_GAP },
  // Sans photo, avec le menu : le texte s'arrête avant le bouton rond (décision 2026-11-21-demandes-sans-photo).
  besideMenu: { paddingRight: 32 + Spacing.two },
  sideRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  sideImage: { width: SIDE_IMAGE, height: SIDE_IMAGE, borderRadius: 8 },
  // La croix sur la petite photo à gauche, en haut à droite, comme celle des grandes photos (`ItemPicture`).
  sideCross: { position: 'absolute', top: Spacing.one, right: Spacing.one, width: 24, height: 24, borderRadius: 12, backgroundColor: '#ffffff', alignItems: 'center', justifyContent: 'center' },
  emptyImage: { alignItems: 'center', justifyContent: 'center', borderWidth: 1 },
  // Plus d'air entre le statut, le titre et la ligne dessous (décision 2026-11-24-mes-partenaires-comme-partenaires).
  sideBody: { flex: 1, gap: Spacing.two },
  avatarBody: { gap: Spacing.half },
  tagBottom: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.one, marginTop: Spacing.one },
  tagAbove: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.one, marginBottom: Spacing.one },
  delete: { padding: Spacing.one },
  // Le texte et la corbeille à sa droite.
  head: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  // Le menu des actions, flottant en haut à droite de la photo (marge de la carte + du texte, puis un retrait) ;
  // ses entrées dessous, par-dessus la photo.
  menu: { position: 'absolute', top: CARD_PADDING + Spacing.two, right: CARD_PADDING + Spacing.two },
  // La pastille des non lus d'une carte de « Messages », en haut à droite, à la hauteur du nom.
  floatingUnread: { position: 'absolute', top: CARD_PADDING, right: CARD_PADDING },
  // La ligne des actions, sous le contenu, à droite.
  actions: { flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'center', gap: Spacing.three },
  pressed: { opacity: 0.6 },
  // Détachées du contenu au-dessus : l'écart de la carte, plus `Spacing.two` (décision 2026-11-27-pastilles-espace-contenu).
  counters: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-end', gap: Spacing.two, marginTop: Spacing.two },
  // Dans la colonne de droite, sous le texte : à gauche comme lui.
  sideCounters: { justifyContent: 'flex-start', marginTop: 0, flexShrink: 1 },
  // La ligne du bas d'une carte à image latérale : les compteurs à gauche, les vues et les clics à droite.
  sideBottom: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: Spacing.two, marginTop: Spacing.two },
  heading: { gap: Spacing.half },
  subtitleLink: { alignSelf: 'flex-start' },
  // Le titre et, à droite, la date.
  // Le message et, à droite, la pastille des non lues.
  messageRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  dateRow: { textAlign: 'right' },
  inlineHeader: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  inlineTitle: { flex: 1 },
  inlineDate: { fontSize: 12, lineHeight: 16 },
  messageText: { flex: 1 },
  message: { fontStyle: 'italic' },
  unreadPill: { minWidth: 24, alignItems: 'center', paddingHorizontal: Spacing.two, paddingVertical: 2, borderRadius: 12 },
  tags: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: Spacing.two },
  // Le statut sur sa ligne, à la hauteur du menu ⋮ (32) qui flotte à droite.
  sideTags: { minHeight: 32, alignItems: 'center' },
  sideStatsInline: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  // Plus d'air entre le statut et le titre, à côté d'une image à gauche (décision 2026-11-24-mes-partenaires-comme-partenaires).
  // La première ligne d'une carte à image latérale : le statut à gauche, à la hauteur du menu ⋮ qui flotte à droite.
  // Sans photo dessous à suivre : à la marge de la carte, près du coin (décision 2026-11-24-mes-partenaires-comme-partenaires).
  sideMenu: { top: CARD_PADDING, right: CARD_PADDING },
  counter: { paddingHorizontal: Spacing.three, paddingVertical: Spacing.one, borderRadius: 12 },
  // Un compteur coloré en bas : la taille des autres compteurs, sa couleur d'étiquette (décision 2026-12-02-demandes-en-bas-de-carte).
  bottomTag: { alignSelf: 'auto', paddingHorizontal: Spacing.three, paddingVertical: Spacing.one, borderRadius: 12 },
});
