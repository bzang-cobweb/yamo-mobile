import * as WebBrowser from 'expo-web-browser';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { profileSubmission } from '@/features/auth/services/ProfileFormService';
import { submitAndFollow, useSuccessHandlers } from '@/features/auth/utils/after-success';
import { errorMessage } from '@/features/auth/utils/error-message';
import { BottomSheet } from '@/shared/components/BottomSheet';
import { showToast } from '@/shared/components/Toast';
import { useI18n } from '@/shared/i18n/I18nContext';
import { ThemedText } from '@/shared/theme/components/themed-text';
import { useTheme } from '@/shared/theme/hooks/use-theme';
import { Spacing } from '@/shared/theme/theme';

import type { FormAction, FormTarget, FormValues } from '../types';

type Props = {
  actions: FormAction[];
  /** Une action qui ouvre un formulaire (`form`) : l'écran qui affiche le formulaire s'en charge. */
  onOpenForm: (target: FormTarget) => void;
  /** Recharger le formulaire affiché (suite `reload`). */
  onReload?: () => void;
  disabled?: boolean;
  /** Les liens alignés comme le titre du formulaire : au centre (la connexion) ou à gauche (décision 2026-11-29-code-retour-et-alignement). */
  align?: 'center' | 'start';
};

/**
 * Les actions servies sous un formulaire, dans l'ordre (décision 2026-11-28-actions-sous-formulaire) : un lien
 * (« Vous ne l'avez pas reçu ? Envoyer un nouveau code », « Mot de passe oublié ? ») ou un bouton secondaire. Une action
 * appelle la route servie avec son corps, puis suit la suite servie (`utils/after-success.ts` : `stay`, `reload`,
 * `back`, `profile`, `sign-out`, la page du code pour un défi) ; ouvre un panneau de choix à la hauteur de son contenu ;
 * ouvre un formulaire (`onOpenForm`) ; ou ouvre une page web (`url`) dans le navigateur de l'app.
 */
export function FormActions({ actions, onOpenForm, onReload, disabled = false, align = 'center' }: Props) {
  const { t } = useI18n();
  const handlers = useSuccessHandlers();
  const [open, setOpen] = useState<string | null>(null);

  async function send(action: FormAction) {
    const submission = action.submission ? profileSubmission(action.submission) : null;
    if (submission === null) {
      showToast(t('error.unknown'), 'danger');

      return;
    }
    try {
      await submitAndFollow(submission, (action.submission?.body ?? {}) as FormValues, { ...handlers, reload: onReload });
    } catch (error) {
      showToast(errorMessage(error, t), 'danger');
    }
  }

  function run(action: FormAction) {
    if (action.choices) {
      setOpen(action.key);

      return;
    }
    if (action.submission) {
      void send(action);

      return;
    }
    if (action.form) {
      onOpenForm(action.form);

      return;
    }
    if (action.url) {
      void WebBrowser.openBrowserAsync(action.url);
    }
  }

  // Les actions entre elles, plus serrées que les champs du formulaire (décision 2026-11-30-liens-resserres).
  return (
    <View style={styles.actions} testID="form-actions">
      {actions.map((action) => (
        <View key={action.key}>
          <ActionControl action={action} disabled={disabled} align={align} onPress={() => run(action)} />
          {action.choices && (
            <BottomSheet visible={open === action.key} title={action.label} fitContent onClose={() => setOpen(null)} testID={`form-action-${action.key}-sheet`}>
              <View style={styles.choices}>
                {action.choices.map((choice) => (
                  <Pressable
                    key={choice.key}
                    accessibilityRole="button"
                    testID={`form-action-${choice.key}`}
                    onPress={() => {
                      setOpen(null);
                      run(choice);
                    }}>
                    <ThemedText type="smallBold">{choice.label}</ThemedText>
                  </Pressable>
                ))}
              </View>
            </BottomSheet>
          )}
        </View>
      ))}
    </View>
  );
}

/** Le lien (avec son texte d'avant), ou le bouton secondaire bordé de la couleur principale. */
function ActionControl({ action, disabled, align, onPress }: { action: FormAction; disabled: boolean; align: 'center' | 'start'; onPress: () => void }) {
  const theme = useTheme();

  if (action.type === 'button') {
    return (
      <Pressable
        accessibilityRole="button"
        testID={`form-action-${action.key}`}
        disabled={disabled}
        style={({ pressed }) => [styles.button, { borderColor: theme.primary }, pressed && styles.pressed]}
        onPress={onPress}>
        <ThemedText type="smallBold" style={{ color: theme.primary }}>
          {action.label}
        </ThemedText>
      </Pressable>
    );
  }

  return (
    <View style={[styles.line, align === 'start' && styles.lineStart]} testID={`form-action-${action.key}-line`}>
      {action.prefix ? <ThemedText themeColor="textSecondary">{action.prefix}</ThemedText> : null}
      <Pressable accessibilityRole="button" testID={`form-action-${action.key}`} disabled={disabled} onPress={onPress}>
        <ThemedText type="linkPrimary">{action.label}</ThemedText>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  actions: { gap: Spacing.one },
  line: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center', gap: Spacing.one },
  lineStart: { justifyContent: 'flex-start' },
  // Un bouton secondaire : bordé de la couleur principale, comme le bouton d'une section.
  button: { alignSelf: 'stretch', alignItems: 'center', borderWidth: 1, borderRadius: 8, paddingVertical: Spacing.three },
  pressed: { opacity: 0.6 },
  choices: { padding: Spacing.four, gap: Spacing.three },
});
