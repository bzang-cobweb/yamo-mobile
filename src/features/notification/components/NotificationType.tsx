import { StyleSheet, View } from 'react-native';

import { StatusTag, type StatusTagValue } from '@/shared/components/StatusTag';
import { ThemedText } from '@/shared/theme/components/themed-text';
import { Spacing } from '@/shared/theme/theme';

/**
 * Le type d'une notification en gras (« Demande de séjour », « Abonnement ») et, juste après, la pastille de son
 * statut (« En attente »), sur la carte (décisions 2026-11-20-type-et-statut et 2026-12-04-statut-apres-le-titre) ; elle
 * passe à la ligne si la place manque.
 */
export function NotificationType({ type, tag, testID }: { type: string; tag: StatusTagValue | null | undefined; testID: string }) {
  return (
    <View style={styles.row} testID={`${testID}-type-row`}>
      <ThemedText type="smallBold" testID={`${testID}-type`}>
        {type}
      </ThemedText>
      {tag && <StatusTag tag={tag} testID={`${testID}-tag`} />}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: Spacing.two },
});
