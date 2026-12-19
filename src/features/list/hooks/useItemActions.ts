import { router, type Href } from 'expo-router';
import { Alert } from 'react-native';

import { profileSubmission } from '@/features/auth/services/ProfileFormService';
import { submitAndFollow, useSuccessHandlers } from '@/features/auth/utils/after-success';
import { APP_LINK } from '@/features/notification/components/NotificationText';
import { ApiError } from '@/shared/api/errors';
import { showToast } from '@/shared/components/Toast';
import { useI18n } from '@/shared/i18n/I18nContext';

import type { ListItemAction } from '../types';
import { setFilterValues } from '../utils/filters';

/** Un écran de l'app (« /notifications »), sans identifiant. */
const APP_SCREEN = /^\/[a-z][a-z0-9/_-]*$/;

type Options = {
  /** Après un envoi, réussi ou non : recharger ce qui l'affiche. */
  onDone: () => Promise<unknown> | void;
  /** Ouvrir le panneau d'une action (`panel`, décision 2026-11-27-action-panneau) ; absent : l'action ne fait rien. */
  onPanel?: (action: ListItemAction) => void;
  /**
   * Ouvrir le formulaire d'une action servie `opens_in: 'sheet'` dans un panneau, par son lien
   * (`/forms/offer.booking.accept?record=9`) ; absent : sa page (décision 2026-12-07-calendrier-boutons-en-panneau).
   */
  onSheet?: (link: string) => void;
};

/**
 * Le geste d'un bouton de carte : demander confirmation s'il en a une, puis ouvrir
 * son panneau (`panel`), son formulaire, son écran (`link`), ou envoyer sa requête (et son code, si elle en envoie un :
 * la page du code, puis la liste rechargée). Le message de l'envoi,
 * réussite ou erreur (celle de l'API, « Ces dates chevauchent… », sinon générique), va dans
 * le bandeau flottant (décision 2026-11-21-bandeau-messages).
 */
export function useItemActions({ onDone, onPanel, onSheet }: Options) {
  const { t } = useI18n();
  const handlers = useSuccessHandlers();

  async function run(action: ListItemAction) {
    // Un panneau de l'app, par-dessus la liste (« Statistiques » d'un partenaire).
    if (action.panel) {
      onPanel?.(action);

      return;
    }
    if (action.form) {
      if (action.opens_in === 'sheet' && onSheet) {
        // Sans enregistrement (« Les packs » du « + » de « Mes packs »), le formulaire seul.
        onSheet(`/forms/${encodeURIComponent(action.form.form)}${action.form.record ? `?record=${encodeURIComponent(action.form.record)}` : ''}`);

        return;
      }
      // Servi `opens_in: page` : une vraie page, avec sa flèche (« + » de « Mes partenaires », décision web
      // 2026-12-19-mes-packs-icone-plus) ; sinon sa modale.
      router.push({ pathname: action.opens_in === 'page' ? '/forms/page/[form]' : '/forms/[form]', params: action.form.record ? { form: action.form.form, record: action.form.record } : { form: action.form.form } });

      return;
    }
    // Une liste avec ses filtres déjà choisis, sans écran à part (« Demandes » d'un logement, la liste des demandes
    // reçues, ce logement choisi : décision 2026-11-21-demandes-comme-mes-reservations).
    if (!action.link && action.list && action.filter) {
      setFilterValues(action.list, action.filter);
      router.push({ pathname: '/lists/[list]', params: { list: action.list } });

      return;
    }
    if (action.link) {
      // Un écran avec ses filtres déjà choisis (« Notifications » d'un logement, décision 2026-11-21-lien-notifications) :
      // les filtres d'abord, puis l'écran, un onglet que l'on rejoint ; une liste (`/lists/…`) avec les siens aussi.
      if (action.filter && action.list) {
        setFilterValues(action.list, action.filter);
      }
      if (action.filter && action.list && APP_SCREEN.test(action.link)) {
        router.navigate(action.link as Href);
      } else if (APP_LINK.test(action.link)) {
        // Un écran de l'app, avec au plus un paramètre (« Calendrier » ouvert sur un jour, `?day=`) : la même règle que
        // les liens des notifications (décision 2026-12-03-actions-carte-app-link).
        router.push(action.link as Href);
      }

      return;
    }
    const submission = action.submission ? profileSubmission({ ...action.submission, label: action.label }) : null;

    if (submission === null) {
      return;
    }

    try {
      // La suite servie (`utils/after-success.ts`) ; un code envoyé (« Vérifier », « Supprimer » un numéro) : la page du
      // code d'abord, le message une fois le code validé, rien si elle est fermée avant (décision
      // 2026-11-28-app-page-du-code). La liste reste affichée : un retour ou le profil n'y donnent que le message, et
      // elle est rechargée ensuite.
      await submitAndFollow(submission, {}, { ...handlers, back: showToast, profile: showToast });
    } catch (error) {
      showToast(error instanceof ApiError ? (Object.values(error.errors)[0]?.[0] ?? error.message) : t('error.unknown'), 'danger');
    }

    await onDone();
  }

  function press(action: ListItemAction) {
    if (action.confirm) {
      Alert.alert(action.confirm, undefined, [
        { text: t('list.cancel'), style: 'cancel' },
        { text: action.label, style: action.style === 'destructive' ? 'destructive' : 'default', onPress: () => void run(action) },
      ]);
    } else {
      void run(action);
    }
  }

  return { press };
}
