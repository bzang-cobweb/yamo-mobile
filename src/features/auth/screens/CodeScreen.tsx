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
 * toute la modale où la page s'ouvre (avec le formulaire qui l'a ouverte, décision 2026-11-29-app-formulaire-en-modale) ;
 * ouverte par un formulaire, la flèche qui y revient (décision 2026-11-29-code-retour-et-alignement) ; le formulaire du code partagé avec la connexion (`CodeForm`). Le défi vient de `verifyByCode`, à qui la page rend le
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

  const { challenge, applyUser, title, afterForm } = shown;

  return (
    // La croix ferme la modale (la pile `profile/(modal)`) : le formulaire dessous aussi.
    // Ouverte par un formulaire, dans sa modale : la flèche revient au formulaire, la croix ferme la modale ; seule dans
    // sa modale (une carte, le menu du haut) : la croix seule (décision 2026-11-29-code-retour-et-alignement).
    <ProfileScreenShell
      // Le titre du formulaire de départ (la tâche) ; ouverte seule, « Code de confirmation » (décision
      // 2026-11-29-titre-du-code).
      title={title || t('auth.confirmationCode')}
      modal
      onClose={afterForm ? undefined : modal.close}
      onCloseAll={afterForm ? modal.close : undefined}>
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
