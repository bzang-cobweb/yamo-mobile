import { StyleSheet, View } from 'react-native';

import { useI18n } from '@/shared/i18n/I18nContext';
import { ReviewReply } from '@/shared/components/ReviewReply';
import { Stars } from '@/shared/components/Stars';
import { ThemedText } from '@/shared/theme/components/themed-text';
import { useTheme } from '@/shared/theme/hooks/use-theme';
import { Spacing } from '@/shared/theme/theme';

import type { FormReview as Review } from '../types';

/**
 * Un avis à lire sous l'en-tête d'un formulaire servi, comme une carte d'avis (décision web 2026-12-10-avis-lecture-carte) :
 * les étoiles, la note entre parenthèses et la date sur une ligne, puis le texte en entier, en italique.
 */
export function FormReview({ review }: { review: Review }) {
  const theme = useTheme();
  const { t, locale } = useI18n();

  return (
    <View style={styles.block} testID="form-review">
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
      {review.text ? (
        <ThemedText style={styles.text} testID="form-review-text">
          {review.text}
        </ThemedText>
      ) : null}
      {review.reply ? <ReviewReply reply={review.reply} testID="form-review-reply" /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  block: { gap: Spacing.two },
  meta: { flexDirection: 'row', alignItems: 'center', gap: Spacing.one },
  date: { flexShrink: 1 },
  text: { fontStyle: 'italic' },
});
