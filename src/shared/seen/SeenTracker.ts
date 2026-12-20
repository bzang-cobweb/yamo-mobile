import { apiClient } from '@/shared/api/ApiClient';

/**
 * Où signaler les cartes apparues à l'écran, servi avec une liste ou un carrousel (décision web
 * 2026-12-20-vues-reelles) : l'app envoie `{ zone, ids }` à `endpoint`, et chaque carte compte une vue.
 */
export type SeenTarget = { endpoint: string; zone: string };

/** Le temps qu'une carte doit rester à l'écran pour compter : une seconde. */
export const SEEN_DELAY = 1000;

/** Les cartes vues partent par lots, au plus toutes les deux secondes. */
export const SEEN_FLUSH_DELAY = 2000;

/** Au plus ce nombre de cartes par envoi (la limite du serveur). */
export const SEEN_BATCH = 50;

type Pending = { target: SeenTarget; ids: Set<string> };

const pending = new Map<string, Pending>();
let flushTimer: ReturnType<typeof setTimeout> | null = null;

/** Envoie les cartes en attente ; un échec est oublié (une vue de moins, rien de plus). */
export function flushSeen(): void {
  if (flushTimer !== null) {
    clearTimeout(flushTimer);
    flushTimer = null;
  }
  const batches = [...pending.values()];
  pending.clear();
  for (const { target, ids } of batches) {
    const all = [...ids].map(Number).filter((id) => Number.isFinite(id));
    for (let start = 0; start < all.length; start += SEEN_BATCH) {
      void apiClient.post(target.endpoint, { zone: target.zone, ids: all.slice(start, start + SEEN_BATCH) }).catch(() => undefined);
    }
  }
}

function queue(target: SeenTarget, id: string): void {
  const key = `${target.endpoint}|${target.zone}`;
  const entry = pending.get(key) ?? { target, ids: new Set<string>() };
  entry.ids.add(id);
  pending.set(key, entry);
  flushTimer ??= setTimeout(flushSeen, SEEN_FLUSH_DELAY);
}

/**
 * Les cartes d'une liste ou d'un carrousel à l'écran (décision web 2026-12-20-vues-reelles) : une carte qui reste
 * visible une seconde est signalée, une seule fois pour la vie du suivi (un affichage de l'écran).
 */
export class SeenTracker {
  private readonly seen = new Set<string>();
  private readonly timers = new Map<string, ReturnType<typeof setTimeout>>();

  constructor(private readonly target: SeenTarget) {}

  /** Les cartes visibles maintenant ; celles qui ne le sont plus avant une seconde ne comptent pas. */
  setVisible(ids: readonly string[]): void {
    const visible = new Set(ids);
    for (const [id, timer] of this.timers) {
      if (!visible.has(id)) {
        clearTimeout(timer);
        this.timers.delete(id);
      }
    }
    for (const id of visible) {
      if (this.seen.has(id) || this.timers.has(id)) {
        continue;
      }
      this.timers.set(
        id,
        setTimeout(() => {
          this.timers.delete(id);
          this.seen.add(id);
          queue(this.target, id);
        }, SEEN_DELAY),
      );
    }
  }

  /** L'écran s'en va : les cartes pas encore restées une seconde ne comptent pas. */
  dispose(): void {
    this.timers.forEach((timer) => clearTimeout(timer));
    this.timers.clear();
  }
}
