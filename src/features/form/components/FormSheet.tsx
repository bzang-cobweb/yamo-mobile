import { StyleSheet } from 'react-native';

import { useFormDefinition } from '@/features/form/hooks/useFormDefinition';
import { BottomSheet, SheetLayer } from '@/shared/components/BottomSheet';
import { FixedFooterLayout } from '@/shared/components/FixedFooterLayout';
import { ToastHost } from '@/shared/components/Toast';
import { Spacing } from '@/shared/theme/theme';

import { formTitle, ProfileForm, profileContentStyle } from '@/features/auth/screens/ProfileFormScreen';

/** Le lien d'un formulaire du profil (`/profile/offer.booking.cancel?record=9`) : son nom et son enregistrement. */
const PROFILE_FORM_LINK = /^\/profile\/([^/?#]+)(?:\?record=([^&#]+))?$/;

/** Le formulaire du profil que désigne `link`, ou `null` si c'est un autre lien. */
export function formLink(link: string): { form: string; record?: string } | null {
  const match = PROFILE_FORM_LINK.exec(link);

  return match ? { form: decodeURIComponent(match[1]), record: match[2] ? decodeURIComponent(match[2]) : undefined } : null;
}

type Props = {
  /** Le lien du formulaire à ouvrir (`/profile/offer.booking.edit?record=9`) ; `null` : fermé. */
  link: string | null;
  onClose: () => void;
  /** Envoyé : le message du serveur (« Demande modifiée. »). Le panneau ne se ferme pas seul. */
  onDone: (message: string) => void;
  /**
   * Vrai : une couche dans la fenêtre du panneau qui l'ouvre (`SheetLayer`), au lieu d'une fenêtre à lui ; à rendre
   * dans `overlay` de ce panneau (décision 2026-12-01-formulaire-par-dessus-la-liste).
   */
  inline?: boolean;
  testID?: string;
};

/**
 * Un formulaire servi dans un panneau, n'importe où dans l'app, au lieu d'un écran (décision 2026-11-26-formulaires-en-panneau), à la hauteur
 * que sert le formulaire (`fit_content`), sinon à sa taille maximale : le titre
 * du formulaire en tête, ses champs qui défilent, son bouton d'envoi fixé en bas du panneau, le bandeau des messages
 * par-dessus.
 */
export function FormSheet({ link, ...props }: Props) {
  const target = link === null ? null : formLink(link);

  return target === null ? null : <LoadedFormSheet key={link ?? ''} {...target} {...props} />;
}

function LoadedFormSheet({ form, record, onClose, onDone, inline = false, testID = 'form-sheet' }: Omit<Props, 'link'> & { form: string; record?: string }) {
  const definition = useFormDefinition(form, record);
  // La hauteur que sert le formulaire : la sienne, ou la taille maximale par défaut (décision 2026-12-01-panneau-hauteur-servie).
  const fitContent = definition.data?.fit_content === true;
  // Sans croix si le formulaire le sert (décision 2026-12-01-sans-croix-servi).
  const closable = definition.data?.closable !== false;

  const content = (
    <FixedFooterLayout contentStyle={styles.content} fit={fitContent} testID={`${testID}-scroll`}>
      <ProfileForm form={form} record={record} onDone={({ message }) => onDone(message)} />
    </FixedFooterLayout>
  );

  // Dans la fenêtre d'un autre panneau : son bandeau des messages sert aussi.
  return inline ? (
    <SheetLayer title={formTitle(definition.data)} onClose={onClose} fitContent={fitContent} closable={closable} testID={testID}>
      {content}
    </SheetLayer>
  ) : (
    <BottomSheet visible title={formTitle(definition.data)} onClose={onClose} fitContent={fitContent} closable={closable} overlay={<ToastHost announce={false} />} testID={testID}>
      {content}
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  content: { ...profileContentStyle, gap: Spacing.three },
});
