import { useQueryClient } from '@tanstack/react-query';
import { StyleSheet, View } from 'react-native';

import { ActionHost } from '@/shared/components/ActionIcon';
import { ReviewIcon } from '@/shared/components/ReviewIcon';
import { ReviewReply } from '@/shared/components/ReviewReply';
import { Stars } from '@/shared/components/Stars';
import { useI18n } from '@/shared/i18n/I18nContext';
import { ThemedText } from '@/shared/theme/components/themed-text';
import { useTheme } from '@/shared/theme/hooks/use-theme';
import { Spacing } from '@/shared/theme/theme';

import { useFormLayer } from '../hooks/useFormLayer';
import type { FormReview as Review } from '../types';
import { FooterAction } from './FooterAction';

/**
 * Un avis à lire sous l'en-tête d'un formulaire servi (décision web 2026-12-10-avis-lecture-carte) : les étoiles, la note entre
 * parenthèses et la date sur une ligne, son drapeau à droite, puis le texte en entier, en italique ; la réponse juste dessous.
 * « Répondre » (`answer`) : le bouton fixe du panneau. Un formulaire ouvert d'ici se pose par-dessus le panneau de l'avis, et
 * l'avis se relit une fois envoyé (contrat web 2027-01-01-signaler-un-avis).
 */
export function FormReview({ review }: { review: Review }) {
  const theme = useTheme();
  const { t, locale } = useI18n();
  const queryClient = useQueryClient();
  const reload = () => void queryClient.invalidateQueries({ queryKey: ['form'] });
  const openForm = useFormLayer(reload, 'review-form');

  return (
    <ActionHost onSheet={openForm ?? undefined} onDone={reload}>
      <View style={styles.block} testID="form-review">
        <View style={styles.head}>
          <View style={styles.meta}>
            <View accessible accessibilityLabel={t('form.ratingValue', { value: String(review.rating) })}>
              <Stars value={review.rating} emptyColor={`${theme.textSecondary}66`} testID="form-review-stars" />
            </View>
            <ThemedText type="small" testID="form-review-rating">
              ({review.rating.toLocaleString(locale, { maximumFractionDigits: 1 })})
            </ThemedText>
            {review.date ? (
              <ThemedText type="small" themeColor="textSecondary" style={styles.date} testID="form-review-date">
                · {review.date}
              </ThemedText>
            ) : null}
          </View>
          {review.action ? <ReviewIcon action={review.action} testID="form-review-action" /> : null}
        </View>
        {review.text ? (
          <ThemedText style={styles.text} testID="form-review-text">
            {review.text}
          </ThemedText>
        ) : null}
        {review.reply ? <ReviewReply reply={review.reply} testID="form-review-reply" /> : null}
        {review.answer ? <FooterAction action={review.answer} testID="form-review-answer" /> : null}
      </View>
    </ActionHost>
  );
}

const styles = StyleSheet.create({
  block: { gap: Spacing.two },
  head: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  meta: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: Spacing.one },
  date: { flexShrink: 1 },
  text: { fontStyle: 'italic' },
});
