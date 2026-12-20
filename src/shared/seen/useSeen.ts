import { createContext, useCallback, useContext, useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import type { FlatListProps, LayoutChangeEvent } from 'react-native';

import { SeenTracker, type SeenTarget } from './SeenTracker';

type ViewabilityConfig = NonNullable<FlatListProps<unknown>['viewabilityConfig']>;
type OnViewableItemsChanged = NonNullable<FlatListProps<unknown>['onViewableItemsChanged']>;

/** Une carte compte à l'écran quand au moins sa moitié l'est. */
export const SEEN_VISIBLE_PART = 0.5;

/** Ce que FlatList appelle « visible » : la moitié de la carte (le temps, c'est `SeenTracker` qui le compte). */
export const SEEN_VIEWABILITY: ViewabilityConfig = { itemVisiblePercentThreshold: SEEN_VISIBLE_PART * 100 };

type Rect = { y: number; height: number };

/**
 * La partie visible d'une page qui défile (l'accueil) : ses carrousels n'y sont vus que s'ils sont dans cette partie.
 * Hors d'une telle page, tout ce qui est rendu est à l'écran.
 */
export class SeenViewport {
  private window: { top: number; bottom: number } = { top: 0, bottom: 0 };
  private readonly listeners = new Set<() => void>();

  get(): { top: number; bottom: number } {
    return this.window;
  }

  set(top: number, height: number): void {
    if (top === this.window.top && top + height === this.window.bottom) {
      return;
    }
    this.window = { top, bottom: top + height };
    this.listeners.forEach((listener) => listener());
  }

  /** L'écran n'est plus affiché (un autre onglet) : plus rien n'y est vu. */
  hide(): void {
    this.set(-1, 0);
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);

    return () => this.listeners.delete(listener);
  };
}

export const SeenViewportContext = createContext<SeenViewport | null>(null);

/** Au moins la moitié de `rect` est dans la fenêtre. */
function inWindow(rect: Rect, window: { top: number; bottom: number }): boolean {
  const overlap = Math.min(rect.y + rect.height, window.bottom) - Math.max(rect.y, window.top);

  return rect.height > 0 && overlap >= rect.height * SEEN_VISIBLE_PART;
}

/**
 * Les clés de `rects` (positions dans la page qui défile) à l'écran ; sans page qui défile autour, toutes. Rendu de
 * nouveau seulement quand ce choix change.
 */
export function useInViewport(rects: Record<string, Rect>): string[] {
  const viewport = useContext(SeenViewportContext);
  const snapshot = useCallback(() => {
    const keys = Object.keys(rects);
    if (viewport === null) {
      return keys.join('|');
    }
    const window = viewport.get();

    return keys.filter((key) => inWindow(rects[key], window)).join('|');
  }, [viewport, rects]);
  const joined = useSyncExternalStore(viewport?.subscribe ?? noSubscribe, snapshot, snapshot);

  return useMemo(() => (joined === '' ? [] : joined.split('|')), [joined]);
}

const noSubscribe = () => () => undefined;

/** Un suivi des cartes vues pour `target`, neuf à chaque `generation` (un nouveau tirage) ; aucun sans `target`. */
export function useSeenTracker(target: SeenTarget | null | undefined, generation = ''): SeenTracker | null {
  const endpoint = target?.endpoint;
  const zone = target?.zone;
  const tracker = useMemo(
    () => (endpoint && zone ? new SeenTracker({ endpoint, zone }) : null),
    // `generation` : un nouveau tirage recompte ses cartes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [endpoint, zone, generation],
  );
  useEffect(() => () => tracker?.dispose(), [tracker]);

  return tracker;
}

/** Les cartes qu'une FlatList dit visibles, à lui passer (`viewabilityConfig`, `onViewableItemsChanged`). */
function useViewableKeys() {
  const [keys, setKeys] = useState<string[]>([]);
  // FlatList refuse qu'on change ce rappel en route : un seul, pour toute la vie de la liste.
  const [onViewableItemsChanged] = useState<OnViewableItemsChanged>(() => ({ viewableItems }: Parameters<OnViewableItemsChanged>[0]) => {
    setKeys(viewableItems.filter((token) => token.isViewable).map((token) => String(token.key)));
  });

  return { keys, flatList: { viewabilityConfig: SEEN_VIEWABILITY, onViewableItemsChanged } };
}

/**
 * Les cartes vues d'une FlatList (décision web 2026-12-20-vues-reelles). Dans une page qui défile (un carrousel de
 * l'accueil), la section qui la porte doit aussi y être à l'écran : passer `onLayout` à cette section, enfant direct du
 * contenu de la page. À passer à la FlatList : `flatList`.
 */
export function useListSeen(target: SeenTarget | null | undefined, generation = '') {
  const tracker = useSeenTracker(target, generation);
  const { keys, flatList } = useViewableKeys();
  const [rect, setRect] = useState<Rect | null>(null);
  const viewport = useContext(SeenViewportContext);
  const rects = useMemo(() => (rect === null ? ({} as Record<string, Rect>) : { section: rect }), [rect]);
  const sectionInView = useInViewport(rects).length > 0 || viewport === null;

  useEffect(() => {
    tracker?.setVisible(sectionInView ? keys : []);
  }, [tracker, sectionInView, keys]);

  const onLayout = useCallback((event: LayoutChangeEvent) => {
    const { y, height } = event.nativeEvent.layout;
    setRect((current) => (current?.y === y && current.height === height ? current : { y, height }));
  }, []);

  return { onLayout, flatList };
}

/**
 * Les cartes vues d'une grille posée dans une page qui défile (le bloc « À la une ») : chaque carte compte quand elle
 * y est à l'écran. `onSectionLayout` à la section (enfant direct du contenu de la page), `onGridLayout` à la grille dans
 * la section, `onCardLayout(id)` à chaque carte de la grille.
 */
export function useGridSeen(target: SeenTarget | null | undefined, generation = '') {
  const tracker = useSeenTracker(target, generation);
  const [sectionY, setSectionY] = useState<number | null>(null);
  const [gridY, setGridY] = useState<number | null>(null);
  const [cards, setCards] = useState<Record<string, Rect>>({});
  const rects = useMemo(() => {
    if (sectionY === null || gridY === null) {
      return {} as Record<string, Rect>;
    }

    return Object.fromEntries(Object.entries(cards).map(([id, card]) => [id, { y: sectionY + gridY + card.y, height: card.height }]));
  }, [sectionY, gridY, cards]);
  const visible = useInViewport(rects);

  useEffect(() => {
    tracker?.setVisible(visible);
  }, [tracker, visible]);

  const onSectionLayout = useCallback((event: LayoutChangeEvent) => setSectionY(event.nativeEvent.layout.y), []);
  const onGridLayout = useCallback((event: LayoutChangeEvent) => setGridY(event.nativeEvent.layout.y), []);
  const onCardLayout = useCallback(
    (id: string) => (event: LayoutChangeEvent) => {
      const { y, height } = event.nativeEvent.layout;
      setCards((current) => (current[id]?.y === y && current[id]?.height === height ? current : { ...current, [id]: { y, height } }));
    },
    [],
  );

  return { onSectionLayout, onGridLayout, onCardLayout };
}
