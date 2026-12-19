import { ActivityIndicator, ScrollView, StyleSheet, View } from 'react-native';

import { BottomSheet } from '@/shared/components/BottomSheet';
import type { MemberRole } from '@/shared/navigation/served';
import { Spacing } from '@/shared/theme/theme';

import { useMember } from '../hooks/useMember';
import { MemberProfileView } from '../screens/MemberScreen';

/**
 * La page d'un membre dans un panneau, à la hauteur de son contenu, sans ses biens : le même profil que sa page
 * (décision web 2026-12-12-profil-en-panneau). Ouvert par un lien servi `/members/{id}` marqué `opens_in: 'sheet'` ;
 * sans titre, donc sans bordure : son nom est déjà sous sa photo (décision web 2026-12-14-profil-panneau-sans-titre) ;
 * ouvert par un bloc d'une page servie, son libellé en titre (« Client », « Annonceur » d'une réservation : « mettre
 * client ou annonceur comme titre », décision web 2026-12-19-panneau-membre-titre-du-bloc).
 */
export function MemberSheet({ member, onClose }: { member: { id: string; title?: string; role?: MemberRole } | null; onClose: () => void }) {
  return member === null ? null : <MemberSheetContent id={member.id} title={member.title} role={member.role} onClose={onClose} />;
}

function MemberSheetContent({ id, title, role, onClose }: { id: string; title?: string; role?: MemberRole; onClose: () => void }) {
  // La fiche du panneau, que le serveur sert plus courte (décision web 2026-12-19-panneau-membre-sans-description).
  // Son rôle pour celui qui l'ouvre : la seule note de ce rôle (décision web 2026-12-19-panneau-membre-note-du-role).
  const query = useMember(id, true, role);

  return (
    <BottomSheet visible title={title ?? ''} onClose={onClose} fitContent testID="member-sheet">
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
  const match = typeof link === 'string' ? /^\/members\/(\d+)(?:\?role=(?:client|advertiser))?$/.exec(link) : null;

  return match ? match[1] : null;
}

const styles = StyleSheet.create({
  body: { padding: Spacing.four, gap: Spacing.four },
  loading: { alignItems: 'center', padding: Spacing.four },
});
