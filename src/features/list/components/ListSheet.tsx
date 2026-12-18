import { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { FormSheet } from '@/features/form/components/FormSheet';
import { ProfileListScreen } from '@/features/auth/screens/ProfileListScreen';
import { SuccessHandlersContext } from '@/features/auth/utils/after-success';
import { BottomSheet } from '@/shared/components/BottomSheet';
import { showToast, ToastHost } from '@/shared/components/Toast';

import { useListDefinition } from '../hooks/useListDefinition';
import { setFilterValues, useListFilters } from '../utils/filters';

type FormTarget = { form: string; record?: string };

type Props = {
  visible: boolean;
  /** La liste servie (`offer.wishlist-picker`) et ses filtres déjà choisis (`{ offer: '12' }`). */
  list: string;
  filter?: Record<string, string>;
  /** Fermé à la croix, ou en touchant à côté. */
  onClose: () => void;
  /** Un envoi de la liste ou de son formulaire a réussi avec la suite `close` : le panneau se ferme, son message affiché. */
  onDone: (message: string) => void;
  /** Ses touchers ne remontent pas à ce qui l'a ouvert (le cœur posé sur une carte). */
  keepTouches?: boolean;
  testID?: string;
};

/**
 * Une liste servie dans un panneau (décision 2026-12-01-panneau-favoris-servi), à la hauteur qu'elle sert
 * (`fit_content`), sinon à sa taille maximale (décision 2026-12-01-panneau-hauteur-servie), avec ou sans croix
 * (`closable`, décision 2026-12-01-sans-croix-servi) : son titre en tête, ses cartes, son pied de page. Le formulaire de
 * création ou du pied de page s'ouvre dans un second panneau, par-dessus la liste, qui reste derrière (décision
 * 2026-12-01-formulaire-par-dessus-la-liste) ; le fermer revient à la liste. Un envoi dont la suite est `close` (toucher
 * une carte, envoyer le formulaire) ferme tout, avec son message. Rien n'y est propre à un écran : la liste, ses textes,
 * ses boutons et ses formulaires viennent du serveur.
 */
export function ListSheet({ visible, list, filter, onClose, onDone, keepTouches = false, testID = 'list-sheet' }: Props) {
  const [form, setForm] = useState<FormTarget | null>(null);
  const chosen = useListFilters(list).values;
  // Les filtres choisis par ce qui ouvre le panneau, avant la liste : pas les cartes d'un autre choix.
  const ready = Object.entries(filter ?? {}).every(([name, value]) => chosen[name] === value);
  const definition = useListDefinition(list, '', chosen);
  const fit = ready && definition.data?.fit_content === true;

  useEffect(() => {
    if (visible && !ready) {
      setFilterValues(list, filter ?? {});
    }
  }, [visible, ready, list, filter]);

  // Fermé, son formulaire se ferme aussi.
  useEffect(() => {
    if (!visible) {
      setForm(null);
    }
  }, [visible]);

  const close = (message: string) => {
    setForm(null);
    showToast(message);
    onDone(message);
  };

  return (
    <SuccessHandlersContext.Provider value={{ close }}>
      <BottomSheet
        visible={visible}
        title={ready ? (definition.data?.title ?? '') : ''}
        // Son sous-titre servi (le titre de l'annonce sous « Avis », décision web 2026-12-18-page-reservation-avis).
        subtitle={ready ? (definition.data?.subtitle ?? null) : null}
        // Formulaire ouvert, le retour d'Android le ferme seul.
        onClose={form ? () => setForm(null) : onClose}
        keepTouches={keepTouches}
        fitContent={fit}
        closable={definition.data?.closable !== false}
        overlay={
          <>
            {/* Par-dessus la liste, dans la même fenêtre (une seule fenêtre iOS à fermer). Sa hauteur et sa croix sont
                celles que sert le formulaire ; une suite `back` ou `profile` le referme, avec le message. */}
            <FormSheet
              inline
              link={form ? sheetLink(form) : null}
              onClose={() => setForm(null)}
              onDone={(message) => {
                setForm(null);
                showToast(message);
              }}
              testID={`${testID}-form`}
            />
            <ToastHost announce={false} />
          </>
        }
        testID={testID}>
        {!visible ? null : ready ? (
          <ProfileListScreen key={JSON.stringify(filter ?? {})} list={list} bare fit={fit} onOpenForm={setForm} />
        ) : (
          <View style={styles.center}>
            <ActivityIndicator testID={`${testID}-loading`} />
          </View>
        )}
      </BottomSheet>
    </SuccessHandlersContext.Provider>
  );
}

/** Le lien du formulaire, tel que `FormSheet` le lit (`/profile/offer.wishlist.create?record=12`). */
function sheetLink({ form, record }: FormTarget): string {
  return `/profile/${encodeURIComponent(form)}${record ? `?record=${encodeURIComponent(record)}` : ''}`;
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});
