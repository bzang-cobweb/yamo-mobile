import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';

import { Avatar } from '@/features/auth/components/Avatar';
import { useAuth } from '@/features/auth/hooks/useAuth';
import { ActionPanel, knowsPanel } from '@/features/list/components/ActionPanel';
import { setFilterValues } from '@/features/list/utils/filters';
import { profileFormService, profileSubmission } from '@/features/auth/services/ProfileFormService';
import { BottomSheet } from '@/shared/components/BottomSheet';
import { Stars } from '@/shared/components/Stars';
import { useI18n } from '@/shared/i18n/I18nContext';
import { ThemedText } from '@/shared/theme/components/themed-text';
import { useTheme } from '@/shared/theme/hooks/use-theme';
import { MaxContentWidth, Spacing } from '@/shared/theme/theme';

import type { OfferReview as Review, OfferReviews as Reviews } from '../types';

/** La liste de tous les avis d'une offre, servie par l'API, l'offre en filtre caché (décision 2026-11-25-liste-avis-generique). */
export const OFFER_REVIEWS_LIST = 'offer.reviews';

/** Le formulaire servi par l'API pour donner son avis. */
export const REVIEW_FORM = 'offer.review';

/** Un bouton d'avis : donner le sien, le modifier, le supprimer. */
export type ReviewAction = 'write' | 'edit' | 'delete';

/**
 * Les boutons d'avis de la fiche (décision 2026-11-20-boutons-avis-fiche) :
 * - aucun avis : « Donner votre avis » dans la section ;
 * - un seul avis, le sien : « Modifier votre avis » dans la section ;
 * - des avis, aucun du membre : « Voir tous les avis » dans la section, « Donner mon
 *   avis » dans la barre fixe du bas ;
 * - plusieurs avis dont le sien : « Voir tous les avis » dans la section, « Modifier »
 *   et « Supprimer » dans la barre fixe.
 * La suppression n'est jamais dans la section. Sans droit d'avis (visiteur,
 * propriétaire), seul « Voir tous les avis » reste.
 */
export function reviewActions(reviews: Reviews, signedIn: boolean): { section: ReviewAction | null; all: boolean; bar: ReviewAction[] } {
  const can = signedIn && reviews.can_review;
  const mine = reviews.mine !== null;

  if (reviews.count === 0) {
    return { section: can && !mine ? 'write' : null, all: false, bar: [] };
  }
  if (mine && reviews.count === 1) {
    return { section: can ? 'edit' : null, all: false, bar: [] };
  }
  if (mine) {
    return { section: null, all: true, bar: can ? ['edit', ...(reviews.delete ? (['delete'] as const) : [])] : [] };
  }

  return { section: null, all: true, bar: can ? ['write'] : [] };
}

/**
 * Retirer son avis, après confirmation ; `onChanged` reçoit le message de l'API.
 * `null` : rien à retirer.
 */
export function useReviewRemoval(reviews: Reviews, onChanged: (message: string | null, failed?: boolean) => void): (() => void) | null {
  const { t } = useI18n();
  const removal = reviews.delete ? profileSubmission(reviews.delete) : null;

  if (removal === null || !reviews.delete) {
    return null;
  }
  const remove = reviews.delete;

  async function submit() {
    if (removal === null) {
      return;
    }

    try {
      await profileFormService.submit(removal, {});
      onChanged(removal.success.message);
    } catch {
      onChanged(t('error.unknown'), true);
    }
  }

  return () =>
    Alert.alert(remove.confirm, undefined, [
      { text: t('list.cancel'), style: 'cancel' },
      { text: remove.label, style: 'destructive', onPress: () => void submit() },
    ]);
}

/**
 * Section « Avis » de la fiche (décision 2026-11-19-contrat-avis-offres) : la
 * moyenne dans le titre de la section, servi par l'API ; les derniers avis servis, puis le
 * bouton que donne `reviewActions` (« Donner votre avis », « Modifier votre avis » ou
 * « Voir tous les avis »). Un visiteur lit « Connectez-vous pour donner votre avis ».
 */
export function OfferReviews({ offerId, reviews, onWrite }: { offerId: string; reviews: Reviews; onWrite: () => void }) {
  const { t } = useI18n();
  const { user } = useAuth();
  const theme = useTheme();
  const actions = reviewActions(reviews, user !== null);
  const allPanel = reviews.all_panel && knowsPanel(reviews.all_panel.name) ? reviews.all_panel : null;
  const [panelOpen, setPanelOpen] = useState(false);
  const { width } = useWindowDimensions();
  // La largeur du contenu de la fiche, ses marges ôtées ; une carte en laisse voir la suivante.
  const contentWidth = Math.min(width, MaxContentWidth / 2) - 2 * Spacing.four;
  const cardWidth = Math.round(contentWidth * 0.85);

  return (
    // Le titre « Avis » est celui de la section repliable de la fiche (décision 2026-11-19-fiche-localisation-accordeon).
    <View style={styles.section} testID="offer-reviews">

      {/* La note moyenne est dans le titre de la section, « Avis (4,7) » (décision 2026-11-25-avis-note-dans-le-titre) ;
          sans avis, une phrase le dit. */}
      {reviews.count === 0 && (
        <ThemedText type="small" themeColor="textSecondary" testID="offer-reviews-empty">
          {t('offer.noReviews')}
        </ThemedText>
      )}

      {/* Les derniers avis servis (10, réglés par Laravel) en carrousel horizontal (décision
          2026-11-25-fiche-avis-carrousel) ; un seul avis prend toute la largeur. */}
      {reviews.latest.length > 0 && (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          snapToInterval={reviews.latest.length > 1 ? cardWidth + Spacing.two : undefined}
          decelerationRate="fast"
          style={styles.carouselFrame}
          contentContainerStyle={styles.carousel}
          testID="offer-reviews-carousel">
          {reviews.latest.map((review) => (
            <View
              key={review.id}
              style={[styles.card, { width: reviews.latest.length > 1 ? cardWidth : contentWidth, borderColor: theme.backgroundSelected }]}
              testID="offer-review-card">
              <ReviewRow review={review} bordered={false} />
            </View>
          ))}
        </ScrollView>
      )}
      {actions.all && (
        <Pressable
          testID="offer-reviews-all"
          accessibilityRole="button"
          onPress={() => {
            // L'offre choisie avant d'ouvrir la liste des avis (décision 2026-11-25-liste-avis-generique).
            setFilterValues(OFFER_REVIEWS_LIST, { offer: offerId });
            // Dans le panneau que sert le serveur (décision 2026-12-02-avis-en-panneau-servi), sinon sa page.
            if (allPanel) {
              setPanelOpen(true);
            } else {
              router.push({ pathname: '/offers/[id]/reviews', params: { id: offerId } });
            }
          }}
          style={({ pressed }) => [styles.button, { borderColor: theme.primary }, pressed && styles.pressed]}>
          <ThemedText type="smallBold" style={{ color: theme.primary }}>
            {t('offer.allReviews', { count: String(reviews.count) })}
          </ThemedText>
        </Pressable>
      )}

      {user === null ? (
        <ThemedText type="small" themeColor="textSecondary" testID="offer-reviews-sign-in">
          {t('offer.signInToReview')}
        </ThemedText>
      ) : (
        actions.section !== null && (
          <Pressable
            testID="offer-review-write"
            accessibilityRole="button"
            onPress={onWrite}
            style={({ pressed }) => [styles.button, { borderColor: theme.primary }, pressed && styles.pressed]}>
            <ThemedText type="smallBold" style={{ color: theme.primary }}>
              {actions.section === 'edit' ? t('offer.editReview') : t('offer.writeReview')}
            </ThemedText>
          </Pressable>
        )
      )}
      {/* Tous les avis, dans le panneau servi, à sa hauteur maximale. */}
      {allPanel && (
        <BottomSheet visible={panelOpen} title={allPanel.title} onClose={() => setPanelOpen(false)} testID="offer-reviews-panel">
          {panelOpen && <ActionPanel name={allPanel.name} record={offerId} />}
        </BottomSheet>
      )}
    </View>
  );
}

/**
 * Un avis, disposé comme ceux de la page d'un membre (« carte avis même affichage que dans la page de profil du membre
 * mais dans une carte et avec la première ligne tronquée », décision web 2026-12-20-avis-comme-le-profil) : sa photo,
 * sinon l'icône d'une personne, son prénom et la date dessous ; les étoiles et la note « (4,5) » ; le commentaire en
 * italique gris, sur une ligne tronquée.
 */
export function ReviewRow({ review, bordered = true }: { review: Review; bordered?: boolean }) {
  const { t, locale } = useI18n();
  const theme = useTheme();

  return (
    <View style={[styles.review, bordered && { borderBottomWidth: 1, borderBottomColor: theme.backgroundSelected }]} testID="offer-review">
      <View style={styles.author}>
        <Avatar user={{ initials: '', avatar_url: review.author_photo ?? null }} size={AUTHOR_SIZE} />
        <View style={styles.authorText}>
          <ThemedText type="smallBold" numberOfLines={1}>
            {review.author}
          </ThemedText>
          {/* La date formatée par le serveur, sous le prénom, plus petite (décision 2026-11-25-dates-formatees-serveur). */}
          {review.date && (
            <ThemedText type="small" themeColor="textSecondary" style={styles.authorDate} testID="offer-review-date">
              {review.date}
            </ThemedText>
          )}
        </View>
      </View>
      <View style={styles.meta}>
        <View accessible accessibilityLabel={t('form.ratingValue', { value: String(review.rating) })} testID="offer-review-stars">
          {/* L'étoile vide en gris du texte secondaire, à 40 % : visible sur le fond des cartes (décision
              2026-11-25-avis-etoile-vide-visible). */}
          <Stars value={review.rating} emptyColor={`${theme.textSecondary}66`} testID="offer-review-stars-value" />
        </View>
        {/* La note en chiffre après les étoiles, comme partout (décision web 2026-12-19-avis-note-toujours). */}
        <ThemedText type="small" testID="offer-review-rating-value">
          ({review.rating.toLocaleString(locale, { maximumFractionDigits: 1 })})
        </ThemedText>
      </View>
      <ThemedText type="small" themeColor="textSecondary" numberOfLines={1} ellipsizeMode="tail" style={styles.comment} testID="offer-review-comment">
        {review.comment}
      </ThemedText>
    </View>
  );
}

/** La taille de la photo de l'auteur d'un avis. */
const AUTHOR_SIZE = 32;


const styles = StyleSheet.create({
  section: { gap: Spacing.two },
  carousel: { gap: Spacing.two },
  // Plus d'air sous le carrousel, avant « Voir tous les avis » (décision 2026-11-26-avis-espace-sous-carrousel).
  carouselFrame: { marginBottom: Spacing.two },
  // Sans fond, une bordure tout autour, coins arrondis comme les cartes des listes (décision
  // 2026-11-25-avis-cartes-bordures).
  card: { borderWidth: 1, borderRadius: 8, paddingHorizontal: Spacing.three },
  summary: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  review: { gap: Spacing.half, paddingVertical: Spacing.two },
  meta: { flexDirection: 'row', alignItems: 'center', gap: Spacing.one },
  author: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  authorText: { flex: 1 },
  authorDate: { fontSize: 12, lineHeight: 16 },
  comment: { fontStyle: 'italic' },
  button: { alignSelf: 'stretch', alignItems: 'center', borderWidth: 1, borderRadius: 8, paddingVertical: Spacing.three },
  pressed: { opacity: 0.6 },
});
