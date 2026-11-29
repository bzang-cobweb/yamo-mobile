import { router } from 'expo-router';
import { useEffect, useState, useSyncExternalStore } from 'react';

import { useI18n } from '@/shared/i18n/I18nContext';
import { useModal } from '@/shared/navigation/modal';

import { CodeForm } from '../components/CodeForm';
import { useAuth } from '../hooks/useAuth';
import { currentCodeRequest, nextChallenge, settleCodePage, subscribeCodePage } from '../utils/code-page';
import { ProfileScreenShell } from './ProfileFormScreen';

/**
 * La page « Code de confirmation » du profil (`/profile/code`, décision 2026-11-28-app-page-du-code), pour tout code
 * demandé par un formulaire du profil ou une action de liste : l'en-tête titré, une croix à droite qui ferme sans valider
 * toute la modale où la page s'ouvre (avec le formulaire qui l'a ouverte, décision 2026-11-29-app-formulaire-en-modale),
 * pas de flèche ; le formulaire du code partagé avec la connexion (`CodeForm`). Le défi vient de `verifyByCode`, à qui la page rend le
 * résultat : le dernier code validé, après être revenue à l'écran d'avant ; `null` si elle est quittée avant.
 */
export function CodeScreen() {
  const { t } = useI18n();
  const { setUser } = useAuth();
  const modal = useModal();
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
    // La croix ferme la modale (la pile `profile/(modal)`) : le formulaire dessous aussi.
    <ProfileScreenShell title={t('auth.confirmationCode')} modal onClose={modal.close}>
      <CodeForm
        challenge={challenge}
        testID="code-step"
        onVerified={(result) => {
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
    </ProfileScreenShell>
  );
}
