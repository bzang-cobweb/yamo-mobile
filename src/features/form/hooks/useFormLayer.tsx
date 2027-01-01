import { SuccessHandlersContext } from '@/features/auth/utils/after-success';
import { useSheetStack } from '@/shared/components/SheetStack';
import { showToast } from '@/shared/components/Toast';

import { FormSheet } from '../components/FormSheet';

const NO_HANDLERS = {};

/**
 * Poser un formulaire servi par-dessus le panneau où se trouve ce contenu, dans la même fenêtre (contrat web
 * 2027-01-01-signaler-un-avis) : sous un avis lu, ou depuis une liste en panneau. `null` hors d'un panneau : le formulaire
 * s'ouvre alors dans le sien. `onSent` : envoyé, son message affiché.
 */
export function useFormLayer(onSent: () => void, testID: string): ((link: string) => void) | null {
  const stack = useSheetStack();
  if (stack === null) {
    return null;
  }

  const close = () => stack.cover(layer(null));
  const layer = (link: string | null) => (
    // Sans les suites du panneau dessous : la suite `close` d'un envoi ne ferme que ce formulaire, la liste reste.
    <SuccessHandlersContext.Provider value={NO_HANDLERS}>
      <FormSheet
        inline
        link={link}
        onClose={close}
        onDone={(message) => {
          close();
          showToast(message);
          onSent();
        }}
        testID={testID}
      />
    </SuccessHandlersContext.Provider>
  );

  return (link) => stack.cover(layer(link), close);
}
