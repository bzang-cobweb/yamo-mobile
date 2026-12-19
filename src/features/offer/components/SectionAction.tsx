import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet } from 'react-native';

import { openAuthSheet } from '@/features/auth/components/AuthSheet';
import { FormSheet, openServedLink } from '@/features/form/components/FormSheet';
import { useAuth } from '@/features/auth/hooks/useAuth';
import { showToast } from '@/shared/components/Toast';
import { APP_LINK } from '@/features/notification/components/NotificationText';
import { setFilterValues } from '@/features/list/utils/filters';
import { ThemedText } from '@/shared/theme/components/themed-text';
import { useTheme } from '@/shared/theme/hooks/use-theme';
import { Spacing } from '@/shared/theme/theme';

import type { OfferSectionAction } from '../types';

/**
 * Le bouton d'une section de la fiche, servi par Laravel (« Envoyer un message » dans « Éditeur », décision
 * 2026-11-26-messages-editeur) : bordé, sur toute la largeur, comme « Voir tous les avis ». Il ouvre le lien de
 * l'app ; un visiteur passe d'abord par la connexion, comme pour « Réserver ». Un lien qui n'est pas de l'app est
 * ignoré. Un formulaire du profil (« Envoyer un message ») s'ouvre dans un panneau à la hauteur du formulaire ; envoyé,
 * le panneau se ferme et le message du serveur s'affiche (décision 2026-11-26-message-editeur-en-panneau).
 */
export function SectionAction({ action, testID }: { action: OfferSectionAction; testID?: string }) {
  const theme = useTheme();
  const { user } = useAuth();
  const [form, setForm] = useState<string | null>(null);

  if (!APP_LINK.test(action.link)) {
    return null;
  }

  function open() {
    if (user === null) {
      openAuthSheet();
    } else if (action.list && action.filter) {
      // Une liste avec ses filtres déjà choisis, comme une action de carte (« Messages » de sa propre annonce).
      setFilterValues(action.list, action.filter);
      router.push({ pathname: '/lists/[list]', params: { list: action.list } });
    } else {
      // Là où le serveur le dit ; sans indication, un formulaire en panneau, comme avant (décision 2026-12-06-ouverture-servie).
      openServedLink(action.link, action.opens_in, setForm, 'sheet');
    }
  }

  return (
    <>
      <Pressable
        testID={testID}
        accessibilityRole="button"
        onPress={open}
        style={({ pressed }) => [styles.button, { borderColor: theme.primary }, pressed && styles.pressed]}>
        <ThemedText type="smallBold" style={{ color: theme.primary }}>
          {action.label}
        </ThemedText>
      </Pressable>
      <FormSheet
        link={form}
        onClose={() => setForm(null)}
        onDone={(message) => {
          setForm(null);
          showToast(message);
        }}
        testID={testID ? `${testID}-form` : undefined}
      />
    </>
  );
}

const styles = StyleSheet.create({
  button: { alignSelf: 'stretch', alignItems: 'center', borderWidth: 1, borderRadius: 8, paddingVertical: Spacing.three, marginTop: Spacing.two },
  pressed: { opacity: 0.6 },
});
