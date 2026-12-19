import { ActivityIndicator, ScrollView, StyleSheet, View } from 'react-native';

import { BottomSheet } from '@/shared/components/BottomSheet';
import { Spacing } from '@/shared/theme/theme';

import { useMember } from '../hooks/useMember';
import { MemberProfileView } from '../screens/MemberScreen';

/**
 * La page d'un membre dans un panneau, à la hauteur de son contenu, sans ses biens : le même profil que sa page
 * (décision web 2026-12-12-profil-en-panneau). Ouvert par un lien servi `/members/{id}` marqué `opens_in: 'sheet'` ;
 * sans titre, donc sans bordure : son nom est déjà sous sa photo (décision web 2026-12-14-profil-panneau-sans-titre).
 */
export function MemberSheet({ member, onClose }: { member: { id: string; title?: string } | null; onClose: () => void }) {
  return member === null ? null : <MemberSheetContent id={member.id} onClose={onClose} />;
}

function MemberSheetContent({ id, onClose }: { id: string; title?: string; onClose: () => void }) {
  // La fiche du panneau, que le serveur sert plus courte (décision web 2026-12-19-panneau-membre-sans-description).
  const query = useMember(id, true);

  return (
    <BottomSheet visible title="" onClose={onClose} fitContent testID="member-sheet">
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
