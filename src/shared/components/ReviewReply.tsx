import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/shared/theme/components/themed-text';
import { useTheme } from '@/shared/theme/hooks/use-theme';
import { Spacing } from '@/shared/theme/theme';

import type { ServedAction } from './ActionIcon';
import { ReviewIcon } from './ReviewIcon';

/** Une réponse servie sous un avis : le nom de son auteur, la date, son texte ; `action`, son drapeau ou son crayon. */
export type ReviewReplyData = { title: string; date?: string | null; text: string; action?: ServedAction | null };

/**
 * La réponse à un avis, en retrait derrière un trait, en entier (contrat web 2026-12-29-repondre-publiquement-a-un-avis) : le
 * nom de son auteur, la date dessous comme pour une personne, le texte (décision web 2027-01-01-reponse-signee-du-nom). La
 * même dans une liste d'avis et dans le panneau d'un avis.
 */
export function ReviewReply({ reply, testID }: { reply: ReviewReplyData; testID: string }) {
  const theme = useTheme();

  return (
    <View style={[styles.block, { borderLeftColor: theme.backgroundSelected }]} testID={testID}>
      <View style={styles.head}>
        <View style={styles.author}>
          <ThemedText type="smallBold" numberOfLines={1}>
            {reply.title}
          </ThemedText>
          {reply.date ? (
            <ThemedText type="small" themeColor="textSecondary" style={styles.date} testID={`${testID}-date`}>
              {reply.date}
            </ThemedText>
          ) : null}
        </View>
        {reply.action ? <ReviewIcon action={reply.action} testID={`${testID}-action`} /> : null}
      </View>
      <ThemedText type="small" themeColor="textSecondary">
        {reply.text}
      </ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  block: { borderLeftWidth: 3, paddingLeft: Spacing.two, marginTop: Spacing.one, gap: Spacing.one },
  head: { flexDirection: 'row', alignItems: 'flex-start', gap: Spacing.two },
  author: { flex: 1 },
  date: { fontSize: 12, lineHeight: 16 },
});
