import { FormLoader } from '@/features/form/components/FormLoader';
import type { FormValues } from '@/features/form/types';
import { useModal } from '@/shared/navigation/modal';

import type { Challenge } from '../types';
import { verifyByCode, type VerifiedResult } from '../utils/code-page';

type Props = {
  /** Formulaire de l'opération (un formulaire du profil). */
  form: string;
  /** Enregistrement auquel le formulaire est lié (une adresse), s'il y en a un. */
  record?: string;
  /** Les paramètres de la demande du formulaire (`?challenge=…`). */
  params?: Record<string, string>;
  /**
   * Envoie le formulaire ; l'API répond par le code envoyé. `null` : l'opération
   * est achevée sans code (formulaire du profil qui n'en demande pas).
   */
  start: (values: FormValues) => Promise<Challenge | null>;
  /** Dernier code validé : compte modifié. */
  onVerified: (result: VerifiedResult) => Promise<void>;
  /** Le titre du formulaire est affiché par l'en-tête de l'écran. */
  hideFormTitle?: boolean;
  /** Le titre de l'écran, repris par la page du code (décision 2026-11-29-titre-du-code). */
  title?: string;
};

/**
 * Opération du profil vérifiée par code : le formulaire de l'opération, puis, pour le code envoyé, la page « Code de
 * confirmation » (`verifyByCode`, décision 2026-11-28-app-page-du-code), qui demande aussi les codes suivants. Rien
 * n'est acquis avant que l'API ait validé le dernier code ; la page fermée avant, on retrouve le formulaire et ses
 * valeurs.
 */
export function ChallengeFlow({ form, record, params, start, onVerified, hideFormTitle = false, title }: Props) {
  const modal = useModal();

  return (
    <FormLoader
      name={form}
      record={record}
      params={params}
      hideTitle={hideFormTitle}
      onSubmit={async (values) => {
        const challenge = await start(values);

        if (challenge === null) {
          return;
        }
        // Le compte renvoyé est repris par le formulaire (un compte supprimé ne l'est pas).
        // Le code dans la modale du formulaire : la flèche y revient, la croix ferme les deux.
        const result = await verifyByCode(challenge, { applyUser: false, open: () => modal.push('code'), title, afterForm: true });

        if (result !== null) {
          await onVerified(result);
        }
      }}
    />
  );
}
