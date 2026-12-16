import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { FormSheet } from '@/features/form/components/FormSheet';
import { showToast } from '@/shared/components/Toast';
import { ThemedView } from '@/shared/theme/components/themed-view';
import { MaxContentWidth, Spacing } from '@/shared/theme/theme';

import { ProfileMenuLinks } from '../components/ProfileMenuLinks';
import { useAuth } from '../hooks/useAuth';
import { useProfileSubMenu } from '../hooks/useProfileSubMenu';

/** Le menu servi par `GET /api/v1/auth/me/menu/space`. */
const SPACE_MENU = 'space';

/**
 * L'onglet à l'icône du logo, après Recherche (demande du 2026-12-01) : les liens servis par l'API (réservations,
 * favoris, offres, partenaires…), comme le menu du profil ; rechargés à chaque retour sur l'onglet.
 */
export function SpaceScreen() {
  const { user } = useAuth();
  const menu = useProfileSubMenu(SPACE_MENU);
  const { refetch } = menu;
  const hasUser = user !== null;
  // Un formulaire servi `opens_in: 'sheet'` dans un panneau, comme dans la page d'une offre : « Mes packs » sans pack ouvre
  // « Les packs » (décision web 2026-12-16-mes-packs-sans-pack-ouvre-les-packs).
  const [sheetForm, setSheetForm] = useState<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      if (hasUser) {
        void refetch();
      }
    }, [hasUser, refetch]),
  );

  return (
    <ThemedView style={styles.container}>
      <SafeAreaView style={styles.container} edges={['left', 'right']}>
        <ScrollView contentContainerStyle={styles.content} testID="space-screen">
          {menu.data === undefined ? <ActivityIndicator testID="space-loading" /> : <ProfileMenuLinks items={menu.data.data} grouped={menu.data.grouped === true} onOpenForm={setSheetForm} />}
        </ScrollView>
      </SafeAreaView>
      {/* Envoyé : le panneau se ferme, le message s'affiche, l'espace se recharge (« Mes packs » et son nombre). */}
      <FormSheet
        link={sheetForm}
        onClose={() => setSheetForm(null)}
        onDone={(message) => {
          setSheetForm(null);
          showToast(message);
          void refetch();
        }}
        testID="space-form-sheet"
      />
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: {
    width: '100%',
    maxWidth: MaxContentWidth / 2,
    alignSelf: 'center',
    alignItems: 'stretch',
    gap: Spacing.three,
    padding: Spacing.four,
    // Juste sous la barre du haut, comme Notifications : un petit espace (demande du 2026-12-01).
    paddingTop: Spacing.two,
  },
});
