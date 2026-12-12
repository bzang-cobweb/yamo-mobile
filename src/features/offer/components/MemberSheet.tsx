import { ActivityIndicator, ScrollView, StyleSheet, View } from 'react-native';

import { BottomSheet } from '@/shared/components/BottomSheet';
import { Spacing } from '@/shared/theme/theme';

import { useMember } from '../hooks/useMember';
import { MemberProfileView } from '../screens/MemberScreen';

/**
 * La page d'un membre dans un panneau, à la hauteur de son contenu, sans ses biens : le même profil que sa page
 * (décision web 2026-12-12-profil-en-panneau). Ouvert par un lien servi `/members/{id}` marqué `opens_in: 'sheet'` ;
 * titré du nom du lien qui l'ouvre (« Client », « Hôte »), sinon de celui de la page du membre (un nom dans un fil).
 */
export function MemberSheet({ member, onClose }: { member: { id: string; title?: string } | null; onClose: () => void }) {
  return member === null ? null : <MemberSheetContent id={member.id} title={member.title} onClose={onClose} />;
}

function MemberSheetContent({ id, title, onClose }: { id: string; title?: string; onClose: () => void }) {
  const query = useMember(id);

  return (
    // Sans titre donné (un nom dans un fil), celui de la page du membre, « Profil ».
    <BottomSheet visible title={title ?? query.data?.title ?? ''} onClose={onClose} fitContent testID="member-sheet">
      <ScrollView contentContainerStyle={styles.body}>
        {query.data ? (
          <MemberProfileView member={query.data} />
        ) : (
          <View style={styles.loading}>
            <ActivityIndicator testID="member-sheet-loading" />
          </View>
        )}
      </ScrollView>
    </BottomSheet>
  );
}

/** L'identifiant d'un lien `/members/{id}`, sinon `null`. */
export function memberIdOf(link: unknown): string | null {
  const match = typeof link === 'string' ? /^\/members\/(\d+)$/.exec(link) : null;

  return match ? match[1] : null;
}

const styles = StyleSheet.create({
  body: { padding: Spacing.four, gap: Spacing.four },
  loading: { alignItems: 'center', padding: Spacing.four },
});
