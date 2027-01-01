import * as WebBrowser from 'expo-web-browser';
import { Alert, Linking, Pressable, StyleSheet, View } from 'react-native';

import { profileSubmission } from '@/features/auth/services/ProfileFormService';
import { submitAndFollow, useSuccessHandlers } from '@/features/auth/utils/after-success';
import { errorMessage } from '@/features/auth/utils/error-message';
import { showToast } from '@/shared/components/Toast';
import { useI18n } from '@/shared/i18n/I18nContext';
import { formSheetLink } from '@/shared/navigation/served';
import { ERROR_COLOR } from '@/shared/theme/colors';
import { ThemedText } from '@/shared/theme/components/themed-text';
import { useTheme } from '@/shared/theme/hooks/use-theme';
import { Spacing } from '@/shared/theme/theme';

import { useFormLayer } from '../hooks/useFormLayer';
import type { FormAction, FormTarget, FormValues } from '../types';
import { formParams } from './DynamicForm';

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
 * `back`, `profile`, `sign-out`, la page du code pour un défi) ; ouvre un formulaire (`onOpenForm`) ; ou ouvre une page
 * web (`url`) dans le navigateur de l'app.
 */
export function FormActions({ actions, onOpenForm, onReload, disabled = false, align = 'center' }: Props) {
  const { t } = useI18n();
  const handlers = useSuccessHandlers();

  // Un formulaire par-dessus ce panneau : envoyé, son message affiché, ce panneau se ferme aussi et l'écran dessous se relit
  // (décision web 2027-01-01-supprimer-avis-formulaire).
  const openOver = useFormLayer(() => handlers.back(''), 'form-action-sheet');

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
    // Une question avant, si l'action en sert une (décision 2026-12-05-membre-formulaire-servi).
    if (action.confirm) {
      Alert.alert(action.confirm, undefined, [
        { text: t('list.cancel'), style: 'cancel' },
        { text: action.label, style: action.destructive ? 'destructive' : 'default', onPress: () => perform(action) },
      ]);

      return;
    }
    perform(action);
  }

  function perform(action: FormAction) {
    if (action.submission) {
      void send(action);

      return;
    }
    if (action.form) {
      const { name, params, opens_in: opensIn } = action.form;
      if (opensIn === 'sheet' && openOver !== null) {
        openOver(formSheetLink({ kind: 'form', form: name, params: formParams(params) }));
      } else {
        onOpenForm(action.form);
      }

      return;
    }
    if (action.url) {
      // Un appel ou un e-mail : l'application du téléphone ; une page web : le navigateur de l'app.
      if (/^(tel|mailto):/.test(action.url)) {
        void Linking.openURL(action.url);
      } else {
        void WebBrowser.openBrowserAsync(action.url);
      }
    }
  }

  // Les actions entre elles, plus serrées que les champs du formulaire (décision 2026-11-30-liens-resserres) ; une action
  // `spaced` se détache de la précédente (décision 2026-11-30-action-espacee).
  return (
    <View style={styles.actions} testID="form-actions">
      {actions.map((action) => (
        <View key={action.key} style={action.spaced === true && styles.spaced} testID={`form-action-${action.key}-item`}>
          <ActionControl action={action} disabled={disabled} align={action.centered ? 'center' : align} onPress={() => run(action)} />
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
        <ThemedText type="linkPrimary" style={action.destructive && styles.destructive}>
          {action.label}
        </ThemedText>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  actions: { gap: Spacing.one },
  // L'écart des champs du formulaire, au lieu de celui des actions.
  spaced: { marginTop: Spacing.three },
  line: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center', gap: Spacing.one },
  lineStart: { justifyContent: 'flex-start' },
  // Un bouton secondaire : bordé de la couleur principale, comme le bouton d'une section.
  button: { alignSelf: 'stretch', alignItems: 'center', borderWidth: 1, borderRadius: 8, paddingVertical: Spacing.three },
  pressed: { opacity: 0.6 },
  destructive: { color: ERROR_COLOR },
});
