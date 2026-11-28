import { router } from 'expo-router';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { StyleSheet, View } from 'react-native';

import { FormLoader } from '@/features/form/components/FormLoader';
import { useI18n } from '@/shared/i18n/I18nContext';
import { Spacing } from '@/shared/theme/theme';

import { ResendCodeLink } from '../components/ResendCodeLink';
import { useAuth } from '../hooks/useAuth';
import { verificationService } from '../services/VerificationService';
import { currentCodeRequest, nextChallenge, settleCodePage, subscribeCodePage } from '../utils/code-page';
import { deviceName } from '../utils/device-name';
import { ProfileScreenShell } from './ProfileFormScreen';

/**
 * La page « Code de confirmation » du profil (`/profile/code`, décision 2026-11-28-app-page-du-code), pour tout code
 * demandé par un formulaire du profil ou une action de liste : l'en-tête titré, une croix à droite qui ferme la page
 * sans valider, pas de flèche ; le formulaire générique `auth.code?challenge=` (sous-titre servi, sans bouton, envoyé
 * dès le sixième chiffre) et « Envoyer un nouveau code ». Le défi vient de `verifyByCode`, à qui la page rend le
 * résultat : le dernier code validé, après être revenue à l'écran d'avant ; `null` si elle est quittée avant.
 */
export function CodeScreen() {
  const { t } = useI18n();
  const { setUser } = useAuth();
  const request = useSyncExternalStore(subscribeCodePage, currentCodeRequest);
  // Le code validé, la demande est close pendant que la page se retire : elle garde son dernier contenu.
  const [shown, setShown] = useState(request);
  if (request !== null && request !== shown) {
    setShown(request);
  }

  useEffect(() => {
    const opened = currentCodeRequest();
    // Ouverte sans défi (lien direct, app relancée) : rien à demander.
    if (opened === null) {
      router.back();

      return undefined;
    }

    // Quittée sans le code (croix, geste, bouton retour) : l'appelant reçoit `null`, rien n'est fait.
    return () => {
      if (currentCodeRequest()?.resolve === opened.resolve) {
        settleCodePage(null);
      }
    };
  }, []);

  if (shown === null) {
    return null;
  }

  const { challenge, applyUser } = shown;

  return (
    <ProfileScreenShell title={t('auth.confirmationCode')} onClose={() => router.back()}>
      <View style={styles.step} testID="code-step">
        <FormLoader
          // Un autre code attendu repart d'un champ vide.
          key={`${challenge.challenge}-${challenge.channel}`}
          name="auth.code"
          params={{ challenge: challenge.challenge }}
          onSubmit={async (values) => {
            const result = await verificationService.verify(challenge, String(values.code ?? ''), deviceName());

            if (result.kind === 'pending') {
              nextChallenge(result.challenge);

              return;
            }
            // Le compte modifié (un numéro vérifié) : l'app le reprend, sauf si l'appelant s'en charge.
            if (result.kind === 'user' && applyUser) {
              setUser(result.user);
            }
            // Retour à l'écran d'avant, puis l'appelant reprend la main (message, rechargement, suite du formulaire).
            router.back();
            settleCodePage(result);
          }}
        />
        <ResendCodeLink challenge={challenge} />
      </View>
    </ProfileScreenShell>
  );
}

const styles = StyleSheet.create({
  step: { gap: Spacing.three },
});
