import { createContext, useContext, type ReactNode } from 'react';

/**
 * Le panneau où se trouve un contenu (contrat web 2027-01-01-signaler-un-avis) : `cover` pose une couche par-dessus lui,
 * dans sa fenêtre (deux fenêtres iOS empilées bloquaient l'écran), `null` la retire ; `menu` y pose de même
 * les entrées d'un menu ⋮ ; `close` ferme tous les
 * panneaux ouverts, avant d'ouvrir une page qui resterait dessous (`closeSheets`). `onBack` : le retour d'Android ferme cette
 * couche seule, pas le panneau ; `back` le dit à la fenêtre, `key` désignant ce qui est posé. Une couche a sa propre pile :
 * un formulaire ouvert depuis un formulaire se pose sur lui (décision web 2027-01-01-supprimer-avis-formulaire). `null` hors
 * d'un panneau.
 */
export type SheetStack = { back: (key: object, onBack?: () => void) => void; cover: (layer: ReactNode, onBack?: () => void) => void; menu: (entries: ReactNode, onBack?: () => void) => void; close: () => void };

export const SheetStackContext = createContext<SheetStack | null>(null);

export function useSheetStack(): SheetStack | null {
  return useContext(SheetStackContext);
}

/** Les panneaux affichés, du plus ancien au plus récent : chacun sait se fermer. */
const opened: (() => void)[] = [];

/** Un panneau s'affiche ; rend de quoi l'oublier quand il se ferme. */
export function registerSheet(close: () => void): () => void {
  opened.push(close);

  return () => {
    opened.splice(opened.indexOf(close), 1);
  };
}

/** Ferme tous les panneaux affichés, le dernier d'abord : les avis d'un membre, puis le panneau de ce membre dessous. */
export function closeSheets() {
  for (const close of [...opened].reverse()) {
    close();
  }
}
