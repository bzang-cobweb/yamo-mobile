import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { FormLoader } from '@/features/form/components/FormLoader';
import { Spacing } from '@/shared/theme/theme';

import { verificationService } from '../services/VerificationService';
import type { Challenge, VerifyResult } from '../types';
import { deviceName } from '../utils/device-name';
import { ResendCodeLink } from './ResendCodeLink';

type Props = {
  challenge: Challenge;
  /** Le code validé : la suite appartient à l'appelant (mot de passe, retour à l'écran d'avant…). */
  onVerified: (result: VerifyResult) => Promise<void> | void;
  /** Sous « Envoyer un nouveau code » (« Essayez autrement » à la connexion). */
  children?: ReactNode;
  testID?: string;
  /** L'identifiant du lien « Envoyer un nouveau code ». */
  resendTestID?: string;
};

/**
 * Le formulaire d'un code, le même à la connexion (panneau) et dans le profil (page « Code de confirmation »),
 * décision 2026-11-28-app-formulaire-du-code : le formulaire générique `auth.code?challenge=` (titre et sous-titre
 * servis, sans bouton, envoyé dès le sixième chiffre), la vérification du code, « Vous ne l'avez pas reçu ? Envoyer un
 * nouveau code », puis ce que l'appelant ajoute. Le cadre (panneau ou page) et la suite restent à l'appelant.
 */
export function CodeForm({ challenge, onVerified, children, testID, resendTestID }: Props) {
  return (
    <View style={styles.step} testID={testID}>
      <FormLoader
        // Un autre défi (autre canal, code suivant) repart d'un champ vide.
        key={`${challenge.challenge}-${challenge.channel}`}
        name="auth.code"
        params={{ challenge: challenge.challenge }}
        onSubmit={async (values) => onVerified(await verificationService.verify(challenge, String(values.code ?? ''), deviceName()))}
      />
      <ResendCodeLink challenge={challenge} testID={resendTestID} />
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  step: { gap: Spacing.three },
});
