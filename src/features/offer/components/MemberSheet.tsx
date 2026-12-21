import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, View } from 'react-native';

import { FormSheet } from '@/features/form/components/FormSheet';

import { ApiError } from '@/shared/api/errors';
import { BottomSheet } from '@/shared/components/BottomSheet';
import { showToast, ToastHost } from '@/shared/components/Toast';
import { useI18n } from '@/shared/i18n/I18nContext';
import { ThemedText } from '@/shared/theme/components/themed-text';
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
export function MemberSheet({ member, onClose }: { member: { id: string; title?: string; booking?: string } | null; onClose: () => void }) {
  return member === null ? null : <MemberSheetContent id={member.id} title={member.title} booking={member.booking} onClose={onClose} />;
}

function MemberSheetContent({ id, title, booking, onClose }: { id: string; title?: string; booking?: string; onClose: () => void }) {
  // La fiche du panneau, que le serveur sert plus courte (décision web 2026-12-19-panneau-membre-sans-description).
  // La réservation d'où il est ouvert : la seule note de son rôle et, acceptée, son téléphone (décisions web
  // 2026-12-19-panneau-membre-note-du-role et 2026-12-19-telephone-de-cette-reservation).
  const query = useMember(id, true, booking);
  const { t } = useI18n();
  const queryClient = useQueryClient();
  // Son formulaire (« Signaler », « Bloquer », « Débloquer ») par-dessus, dans la même fenêtre : deux fenêtres iOS
  // empilées bloquaient l'écran (« quand je clique sur débloquer tout l'écran plante »).
  const [form, setForm] = useState<string | null>(null);

  return (
    <BottomSheet
      visible
      title={title ?? ''}
      onClose={form ? () => setForm(null) : onClose}
      fitContent
      overlay={
        <>
          <FormSheet
            inline
            link={form}
            onClose={() => setForm(null)}
            onDone={(message) => {
              setForm(null);
              showToast(message);
              // Le profil se relit : « Débloquer » devient « Bloquer », « Signaler » « Voir mon signalement ».
              void queryClient.invalidateQueries({ queryKey: ['member'] });
            }}
            testID="member-sheet-form"
          />
          <ToastHost announce={false} />
        </>
      }
      testID="member-sheet">
      <ScrollView contentContainerStyle={styles.body}>
        {query.data ? (
          <MemberProfileView member={query.data} openSheet={setForm} closeSheet={onClose} />
        ) : query.error instanceof ApiError && query.error.status === 404 ? (
          // Page qui ne s'ouvre plus (compte suspendu, contrat 2026-12-20-suspension-et-suite-des-signalements).
          <ThemedText themeColor="textSecondary" style={styles.centered} accessibilityRole="alert" testID="member-sheet-unavailable">
            {t('member.unavailable')}
          </ThemedText>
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
  const match = typeof link === 'string' ? /^\/members\/(\d+)(?:\?booking=\d+)?$/.exec(link) : null;

  return match ? match[1] : null;
}

const styles = StyleSheet.create({
  body: { padding: Spacing.four, gap: Spacing.four },
  loading: { alignItems: 'center', padding: Spacing.four },
  centered: { textAlign: 'center' },
});
