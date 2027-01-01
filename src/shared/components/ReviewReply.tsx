import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/shared/theme/components/themed-text';
import { useTheme } from '@/shared/theme/hooks/use-theme';
import { Spacing } from '@/shared/theme/theme';

/** Une réponse servie sous un avis : « Réponse de l'annonceur · 3 janv. 2027 », puis son texte. */
export type ReviewReplyData = { title: string; text: string };

/**
 * La réponse à un avis, en retrait derrière un trait, en entier (contrat web 2026-12-29-repondre-publiquement-a-un-avis) :
 * la même dans une liste d'avis et dans le panneau d'un avis.
 */
export function ReviewReply({ reply, testID }: { reply: ReviewReplyData; testID: string }) {
  const theme = useTheme();

  return (
    <View style={[styles.block, { borderLeftColor: theme.backgroundSelected }]} testID={testID}>
      <ThemedText type="smallBold">{reply.title}</ThemedText>
      <ThemedText type="small" themeColor="textSecondary">
        {reply.text}
      </ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  block: { borderLeftWidth: 3, paddingLeft: Spacing.two, marginTop: Spacing.one, gap: Spacing.one },
});
