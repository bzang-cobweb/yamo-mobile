import { StyleSheet, View } from 'react-native';

import { FormLoader } from '@/features/form/components/FormLoader';
import type { FormDefinition, FormTarget } from '@/features/form/types';
import { Spacing } from '@/shared/theme/theme';

import { verificationService } from '../services/VerificationService';
import type { Challenge, VerifyResult } from '../types';
import { deviceName } from '../utils/device-name';

type Props = {
  challenge: Challenge;
  /** Le code validé : la suite appartient à l'appelant (mot de passe, retour à l'écran d'avant…). */
  onVerified: (result: VerifyResult) => Promise<void> | void;
  /** La définition chargée (le titre du panneau, `navigation_title`). */
  onDefinition?: (definition: FormDefinition) => void;
  /** Une action sous le code ouvre un formulaire (« Essayez autrement », décision 2026-11-30-essayer-une-autre-methode). */
  onOpenForm?: (target: FormTarget) => void;
  testID?: string;
};

/**
 * Le formulaire d'un code, le même à la connexion (panneau) et dans le profil (page « Code de confirmation »),
 * décision 2026-11-28-app-formulaire-du-code : le formulaire générique `auth.code?challenge=` (titre et sous-titre
 * servis, sans bouton, envoyé dès le sixième chiffre) et la vérification du code. L'action sous le code (« Envoyer un
 * nouveau code ») est servie avec le formulaire (décision 2026-11-28-actions-sous-formulaire). Le cadre (panneau ou
 * page) et la suite restent à l'appelant.
 */
export function CodeForm({ challenge, onVerified, onDefinition, onOpenForm, testID }: Props) {
  return (
    <View style={styles.step} testID={testID}>
      <FormLoader
        // Un autre défi (autre canal, code suivant) repart d'un champ vide.
        key={`${challenge.challenge}-${challenge.channel}`}
        name="auth.code"
        params={{ challenge: challenge.challenge }}
        onSubmit={async (values) => onVerified(await verificationService.verify(challenge, String(values.code ?? ''), deviceName()))}
        onDefinition={onDefinition}
        onOpenForm={onOpenForm}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  step: { gap: Spacing.three },
});
