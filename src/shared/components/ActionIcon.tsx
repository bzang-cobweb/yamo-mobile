import { SymbolView, type SFSymbol } from 'expo-symbols';
import { createContext, useContext, type PropsWithChildren, type ReactNode } from 'react';
import { Pressable, type Insets, type StyleProp, type ViewStyle } from 'react-native';

import { useItemActions } from '@/features/list/hooks/useItemActions';
import type { ListItemAction, ListItemDelete } from '@/features/list/types';

/**
 * Une action servie par le serveur, la même forme pour toute icône (décision web 2026-12-15-composant-icone-action) :
 * ouvrir un formulaire en page (`form`) ou en panneau (`form` + `opens_in: 'sheet'`), un écran (`link`), une liste
 * (`list` + `filter`), un panneau de l'app (`panel`), ou envoyer (`submission`), après `confirm` s'il y en a une.
 */
export type ServedAction = Pick<ListItemAction, 'label'> & Partial<Omit<ListItemAction, 'label'>>;

type Host = {
  /** Ouvrir un formulaire servi dans un panneau, par son lien (`/profile/subscription.pack.remove_offer?record=2.7`). */
  onSheet?: (link: string) => void;
  /** Ouvrir un panneau de l'app (`panel`). */
  onPanel?: (action: ListItemAction) => void;
  /** Après un envoi : recharger ce qui l'affiche. */
  onDone?: () => Promise<unknown> | void;
};

const ActionHostContext = createContext<Host>({});

/**
 * Ce que l'écran sait faire pour les icônes qu'il affiche : ouvrir un panneau de formulaire, un panneau de l'app, se
 * recharger après un envoi. Sans hôte : le formulaire en page, rien à recharger.
 */
export function ActionHost({ onSheet, onPanel, onDone, children }: PropsWithChildren<Host>) {
  return <ActionHostContext.Provider value={{ onSheet, onPanel, onDone }}>{children}</ActionHostContext.Provider>;
}

/** Une action servie complétée de ses valeurs par défaut, pour le geste commun (`useItemActions`). */
export function toItemAction(action: ServedAction): ListItemAction {
  return { style: 'default', confirm: null, submission: null, form: null, ...action } as ListItemAction;
}

/** Le geste d'une action servie, avec l'hôte de l'écran : pour une icône, ou pour une entrée de menu qui en reprend une. */
export function useServedAction() {
  const host = useContext(ActionHostContext);
  const { press } = useItemActions({ onDone: host.onDone ?? (() => undefined), onPanel: host.onPanel, onSheet: host.onSheet });

  return (action: ServedAction) => press(toItemAction(action));
}

type Props = {
  action: ServedAction;
  /** Ce qui est dessiné (une pastille, un compteur) ; absent : l'icône servie (`action.icon`). */
  children?: ReactNode;
  size?: number;
  tintColor?: string;
  style?: StyleProp<ViewStyle> | ((state: { pressed: boolean }) => StyleProp<ViewStyle>);
  hitSlop?: number | Insets;
  /** Pour l'accessibilité ; absent : le libellé de l'action. */
  accessibilityLabel?: string;
  testID?: string;
};

/**
 * Toute icône que le serveur rend actionnable (croix, bulle, pastille, icône de barre ou de lien) : elle sait tout ce
 * qu'une action servie peut faire, et ne reçoit pas son propre `onPress` (« il faut plutôt centraliser et faire un
 * composant icon », décision web 2026-12-15-composant-icone-action).
 */
export function ActionIcon({ action, children, size = 18, tintColor, style, hitSlop = 8, accessibilityLabel, testID }: Props) {
  const run = useServedAction();
  const icon = action.icon;

  return (
    <Pressable accessibilityRole="button" accessibilityLabel={accessibilityLabel ?? action.label} hitSlop={hitSlop} onPress={() => run(action)} style={style} testID={testID}>
      {children ?? (icon ? <SymbolView name={{ ios: icon.ios as SFSymbol, android: icon.android as never, web: icon.android as never }} size={size} tintColor={tintColor} /> : null)}
    </Pressable>
  );
}

/**
 * Le retrait d'une carte (`delete`), en action servie : son formulaire dans un panneau s'il en sert un (« Retirer du
 * pack ») ; sinon son envoi, après sa confirmation — sauf la croix sur la photo, qui retire aussitôt quand le serveur ne
 * demande pas `confirm_on_image` (« Récemment consultés », décision 2026-11-27-listes-de-favoris).
 */
export function deleteAction(remove: ListItemDelete, onImage = false): ServedAction {
  const { label, confirm, form, on_image: _onImage, confirm_on_image: confirmOnImage, ...submission } = remove;
  if (form) {
    return { label, style: 'destructive', form, opens_in: 'sheet' };
  }

  return { label, style: 'destructive', confirm: onImage && !confirmOnImage ? null : confirm, submission };
}
