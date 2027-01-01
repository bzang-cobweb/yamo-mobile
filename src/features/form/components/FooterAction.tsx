import { useEffect, useId, useLayoutEffect, useRef } from 'react';

import { useServedAction, type ServedAction } from '@/shared/components/ActionIcon';
import { useFixedFooter } from '@/shared/components/FixedFooterLayout';

import { SubmitButton } from './DynamicForm';

/**
 * Le bouton d'un panneau qui n'envoie rien, servi : « Répondre » sous l'avis d'un client (décision web
 * 2027-01-01-repondre-dans-son-panneau), « Ouvrir la discussion » de « Mon signalement » (décision web
 * 2027-01-01-mon-signalement-en-panneau). Dans la barre fixe du panneau, sinon sous le contenu.
 */
export function FooterAction({ action, testID }: { action: ServedAction; testID: string }) {
  const footer = useFixedFooter();
  const id = useId();
  const follow = useServedAction();
  const press = useRef(() => follow(action));
  useEffect(() => {
    press.current = () => follow(action);
  });

  useLayoutEffect(() => {
    footer?.set(id, <SubmitButton label={action.label} busy={false} submitting={false} destructive={false} onPress={() => press.current()} testID={testID} />);

    return () => footer?.set(id, null);
  }, [footer, id, action.label, testID]);

  return footer === null ? <SubmitButton label={action.label} busy={false} submitting={false} destructive={false} onPress={() => follow(action)} testID={testID} /> : null;
}
