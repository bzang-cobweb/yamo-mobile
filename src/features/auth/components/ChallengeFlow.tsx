import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { FormLoader } from '@/features/form/components/FormLoader';
import type { FormValues } from '@/features/form/types';
import { useI18n } from '@/shared/i18n/I18nContext';
import { useBackStep } from '@/shared/navigation/BackStack';
import { ThemedText } from '@/shared/theme/components/themed-text';
import { Spacing } from '@/shared/theme/theme';

import { verificationService } from '../services/VerificationService';
import type { Challenge, VerifyResult } from '../types';
import { deviceName } from '../utils/device-name';
import { ResendCodeLink } from './ResendCodeLink';

type Props = {
  /** Formulaire de la première étape (`auth.login`, `auth.register`, un formulaire du profil…). */
  form: string;
  /** Enregistrement auquel le premier formulaire est lié (une adresse), s'il y en a un. */
  record?: string;
  /**
   * Envoie la première étape ; l'API répond par le code envoyé. `null` : l'opération
   * est achevée sans code (formulaire du profil qui n'en demande pas).
   */
  start: (values: FormValues) => Promise<Challenge | null>;
  /** Dernier code validé : session ouverte ou compte modifié. */
  onVerified: (result: Exclude<VerifyResult, { kind: 'pending' }>) => Promise<void>;
  /** Le titre du premier formulaire est affiché par l'en-tête de l'écran. */
  hideFormTitle?: boolean;
};

/**
 * Opération vérifiée par code : le formulaire de l'opération, puis le formulaire
 * `auth.code?challenge=` pour chaque code envoyé (son sous-titre, servi, dit où le code est parti ; renvoi possible).
 * Rien n'est acquis avant que l'API ait validé le dernier code.
 */
export function ChallengeFlow({ form, record, start, onVerified, hideFormTitle = false }: Props) {
  const [challenge, setChallenge] = useState<Challenge | null>(null);

  return (
    <>
      {/* Le formulaire reste monté pendant l'étape de code : en y revenant, on retrouve
          son étape et ses valeurs. */}
      <View style={challenge === null ? undefined : styles.hidden}>
        <FormLoader name={form} record={record} hideTitle={hideFormTitle} onSubmit={async (values) => setChallenge(await start(values))} />
      </View>
      {challenge !== null && (
        <CodeStep
          // Un nouveau code (inscription : e-mail puis téléphone) repart d'un champ vide.
          key={`${challenge.challenge}-${challenge.channel}`}
          challenge={challenge}
          onBack={() => setChallenge(null)}
          onSubmit={async (values) => {
            const result = await verificationService.verify(challenge, String(values.code ?? ''), deviceName());

            if (result.kind === 'pending') {
              setChallenge(result.challenge);
            } else {
              await onVerified(result);
            }
          }}
        />
      )}
    </>
  );
}

type CodeStepProps = {
  challenge: Challenge;
  /** Revenir au formulaire de l'opération ; absent (le panneau du code, qui se ferme par sa croix) : pas de retour. */
  onBack?: () => void;
  onSubmit: (values: FormValues) => Promise<void>;
};

/**
 * L'étape du code d'une opération du profil, ou d'une action de liste qui envoie un code : le formulaire générique
 * `auth.code?challenge=` (sous-titre servi, sans bouton, envoyé dès le sixième chiffre : contrat
 * 2026-11-28-panneau-et-profil), « Vous ne l'avez pas reçu ? Envoyer un nouveau code », le retour.
 */
export function CodeStep({ challenge, onBack, onSubmit }: CodeStepProps) {
  const { t } = useI18n();
  // Avec un en-tête de retour, sa flèche revient au formulaire ; sinon, un lien dans l'étape.
  const hasBackHeader = useBackStep(onBack !== undefined, () => onBack?.());

  return (
    <View style={styles.step} testID="code-step">
      <FormLoader name="auth.code" params={{ challenge: challenge.challenge }} onSubmit={onSubmit} />
      <ResendCodeLink challenge={challenge} />
      {onBack !== undefined && !hasBackHeader && (
        <Pressable accessibilityRole="button" style={styles.back} testID="code-back" onPress={onBack}>
          <ThemedText type="linkPrimary">← {t('auth.previousStep')}</ThemedText>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  step: { gap: Spacing.three },
  back: { alignSelf: 'center' },
  hidden: { display: 'none' },
});
