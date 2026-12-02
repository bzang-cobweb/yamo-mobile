import { StyleSheet, View } from 'react-native';

import { Stars } from '@/shared/components/Stars';
import { ThemedText } from '@/shared/theme/components/themed-text';
import { useTheme } from '@/shared/theme/hooks/use-theme';
import { Spacing } from '@/shared/theme/theme';

import type { NotificationBox } from '../types';

/**
 * Les encadrés servis sous la conversation d'une page de notification (décision 2026-12-02-avis-encadre-demande) :
 * un titre, des étoiles et la note s'il y en a une, un texte, une date. Le premier : l'avis du membre sur l'offre.
 */
export function DetailBoxes({ boxes }: { boxes: NotificationBox[] }) {
  const theme = useTheme();

  if (boxes.length === 0) {
    return null;
  }

  return (
    <View style={styles.list} testID="notification-detail-boxes">
      {boxes.map((box, index) => (
        <View key={`${box.title}-${index}`} style={[styles.box, { borderColor: theme.backgroundSelected }]} testID={`notification-detail-box-${index}`}>
          <ThemedText type="smallBold" testID={`notification-detail-box-${index}-title`}>
            {box.title}
          </ThemedText>
          {box.rating !== null && box.rating !== undefined && (
            <View style={styles.rating}>
              <Stars value={box.rating} emptyColor={theme.backgroundSelected} testID={`notification-detail-box-${index}-stars`} />
              {box.rating_text && <ThemedText type="small">{box.rating_text}</ThemedText>}
            </View>
          )}
          {box.text && (
            <ThemedText type="small" testID={`notification-detail-box-${index}-text`}>
              {box.text}
            </ThemedText>
          )}
          {box.stamp && (
            <ThemedText type="small" themeColor="textSecondary" style={styles.stamp}>
              {box.stamp}
            </ThemedText>
          )}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: Spacing.two, marginTop: Spacing.three },
  box: { borderWidth: 1, borderRadius: 12, padding: Spacing.three, gap: Spacing.one },
  rating: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  stamp: { textAlign: 'right' },
});
