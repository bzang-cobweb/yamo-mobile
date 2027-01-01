import { useQueryClient } from '@tanstack/react-query';
import { router, type Href } from 'expo-router';
import { showToast } from '@/shared/components/Toast';
import { useCallback, useContext, useEffect, useState } from 'react';
import { StyleSheet } from 'react-native';

import { useFormDefinition } from '@/features/form/hooks/useFormDefinition';
import { BottomSheet, SheetLayer } from '@/shared/components/BottomSheet';
import { FixedFooterLayout } from '@/shared/components/FixedFooterLayout';
import { ToastHost } from '@/shared/components/Toast';
import { BackStackProvider, useBack, useCurrentFormStep } from '@/shared/navigation/BackStack';
import { formSheetLink, openServed, type OpensIn } from '@/shared/navigation/served';
import { Spacing } from '@/shared/theme/theme';

import { formTitle, ProfileForm } from '@/features/auth/screens/ProfileFormScreen';
import { profileContentStyle } from '@/features/auth/utils/profile-content-style';
import { SuccessHandlersContext } from '@/features/auth/utils/after-success';

/** Le lien d'un formulaire servi (`/forms/offer.booking.cancel?record=9` ; l'ancien `/profile/…` des liens déjà envoyés) : son nom et son enregistrement. */
const PROFILE_FORM_LINK = /^\/(?:forms|profile)\/([^/?#]+)(?:\?record=([^&#]+))?$/;

/** Le formulaire du profil que désigne `link`, ou `null` si c'est un autre lien. */
export function formLink(link: string): { form: string; record?: string } | null {
  const match = PROFILE_FORM_LINK.exec(link);

  return match ? { form: decodeURIComponent(match[1]), record: match[2] ? decodeURIComponent(match[2]) : undefined } : null;
}

/** Où le serveur dit d'ouvrir un lien : dans un panneau ou sur une page (décision 2026-12-06-ouverture-servie). */
export type { OpensIn } from '@/shared/navigation/served';

/**
 * Ouvre un lien servi là où le serveur le dit (`opens_in`, contrat web 2026-12-19-ouverture-servie-partout) : un
 * formulaire en panneau par `openSheet`, le reste par l'ouvreur unique (`openServed`) ; sans indication, une page.
 */
export function openServedLink(link: string, opensIn: OpensIn | null | undefined, openSheet: (link: string) => void): void {
  openServed(
    { link, opens_in: opensIn ?? null },
    {
      sheet: (target) => {
        if (target.kind !== 'form') {
          return false;
        }
        openSheet(formSheetLink(target));

        return true;
      },
    },
  );
}

type Props = {
  /** Le lien du formulaire à ouvrir (`/forms/offer.booking.edit?record=9`) ; `null` : fermé. */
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
  // Une couche (`inline`) garde le dernier formulaire le temps de redescendre, puis cesse de le rendre (décision
  // 2026-12-01-couche-animee).
  const [shown, setShown] = useState<string | null>(link);
  const hide = useCallback(() => setShown(null), []);

  useEffect(() => {
    if (link !== null) {
      setShown(link);
    }
  }, [link]);

  if (!props.inline) {
    return target === null ? null : <LoadedFormSheet key={link ?? ''} {...target} {...props} />;
  }
  const kept = shown === null ? null : formLink(shown);

  return kept === null ? null : <LoadedFormSheet key={shown ?? ''} {...kept} {...props} visible={link !== null} onHidden={hide} />;
}

/**
 * Ses propres retours d'étape : un formulaire à étapes du panneau ne s'inscrit pas dans ceux de l'écran dessous, et la
 * flèche de l'en-tête du panneau revient à l'étape précédente dès la deuxième (« il n'y a pas de flèche retour sur le
 * header », décision web 2026-12-16-prendre-un-pack-depuis-une-offre).
 */
function LoadedFormSheet(props: Omit<Props, 'link'> & { form: string; record?: string; visible?: boolean; onHidden?: () => void }) {
  return (
    <BackStackProvider>
      <FormSheetBody {...props} />
    </BackStackProvider>
  );
}

function FormSheetBody({
  form: servedForm,
  record: servedRecord,
  onClose,
  onDone: servedOnDone,
  inline = false,
  visible = true,
  onHidden,
  testID = 'form-sheet',
}: Omit<Props, 'link'> & { form: string; record?: string; visible?: boolean; onHidden?: () => void }) {
  // Le formulaire montré : celui ouvert, puis celui que l'envoi désigne (suite `next`, décision web
  // 2026-12-17-etape-apres-envoi), dans le même panneau.
  const [{ form, record }, setShown] = useState<{ form: string; record?: string }>({ form: servedForm, record: servedRecord });
  // Envoyé : le formulaire est oublié, rouvert il est relu (« Bloquer » devient « Débloquer », contrat web
  // 2026-12-20-bloquer-un-membre), où qu'il ait été ouvert (une page, une liste, un panneau servi).
  const queryClient = useQueryClient();
  const onDone = (message: string) => {
    queryClient.removeQueries({ queryKey: ['form', servedForm] });
    servedOnDone(message);
  };
  // Passé à l'étape suivante : l'envoi a eu lieu ; fermer le panneau est alors une fin d'envoi (`onDone`, l'écran dessous
  // se relit), pas un abandon.
  const [sent, setSent] = useState(false);
  // Le message a déjà paru en passant à l'étape suivante : la fermeture relit seulement l'écran dessous, sans message.
  const close = sent ? () => onDone('') : onClose;
  const definition = useFormDefinition(form, record);
  // La hauteur que sert le formulaire : la sienne, ou la taille maximale par défaut (décision 2026-12-01-panneau-hauteur-servie).
  const fitContent = definition.data?.fit_content === true;
  // Sans croix si le formulaire le sert (décision 2026-12-01-sans-croix-servi).
  const closable = definition.data?.closable !== false;

  // La suite `close` d'un envoi ferme ce panneau, comme `back` : sans elle, le formulaire restait ouvert sous son message
  // (« prendre un pack reste sur le formulaire après avoir pris le pack »). Dans un panneau qui sait déjà fermer (une liste
  // en panneau, `ListSheet`), le sien l'emporte : tout se ferme.
  const inherited = useContext(SuccessHandlersContext);
  // À partir de la deuxième étape, la flèche ; à la première, la croix seule.
  const step = useCurrentFormStep();
  const back = useBack();
  const onBack = step !== null && step > 0 ? back : undefined;
  const content = (
    <SuccessHandlersContext.Provider
      value={{
        close: onDone,
        ...inherited,
        // L'étape suivante servie : ce formulaire-ci laisse sa place, le panneau reste ouvert.
        next: (link, message) => {
          const following = formLink(link);
          if (following === null) {
            onDone(message);

            return;
          }
          // Le message de l'envoi, tout de suite, dans le panneau (« la notification n'apparaît qu'à la fermeture »).
          showToast(message);
          setSent(true);
          setShown(following);
        },
      }}>
      <FixedFooterLayout contentStyle={styles.content} fit={fitContent} testID={`${testID}-scroll`}>
        <ProfileForm key={`${form}?${record ?? ''}`} form={form} record={record} onDone={({ message }) => onDone(message)} />
      </FixedFooterLayout>
    </SuccessHandlersContext.Provider>
  );

  // Dans la fenêtre d'un autre panneau : son bandeau des messages sert aussi.
  return inline ? (
    <SheetLayer visible={visible} onHidden={onHidden} title={formTitle(definition.data)} subtitle={definition.data?.navigation_subtitle ?? null} onBack={onBack} onClose={close} fitContent={fitContent} closable={closable} testID={testID}>
      {content}
    </SheetLayer>
  ) : (
    <BottomSheet visible title={formTitle(definition.data)} subtitle={definition.data?.navigation_subtitle ?? null} onBack={onBack} onClose={close} fitContent={fitContent} closable={closable} overlay={<ToastHost announce={false} />} testID={testID}>
      {content}
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  content: { ...profileContentStyle, gap: Spacing.three },
});
