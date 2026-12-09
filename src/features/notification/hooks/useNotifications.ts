import { useQuery } from '@tanstack/react-query';
import { useCallback, useRef, useState } from 'react';

import { useAuth } from '@/features/auth/hooks/useAuth';
import { useI18n } from '@/shared/i18n/I18nContext';

import { notificationService } from '../services/NotificationService';
import type { HistoryMore, NotificationStep } from '../types';

const DETAIL_KEY = ['conversations', 'detail'];

/** Ses messages non lus (la pastille de l'onglet « Messages », chantier 2026-12-08-conversations). */
export function useConversationUnreadCount() {
  const { user } = useAuth();

  return useQuery({ queryKey: ['conversations', 'unread', user?.id], queryFn: () => notificationService.conversationUnreadCount(), enabled: user !== null });
}

/** Une conversation, pour sa page, lue à son ouverture par le serveur (chantier 2026-12-08-conversations). */
export function useNotification(id: string) {
  const { locale } = useI18n();

  return useQuery({
    queryKey: [...DETAIL_KEY, id, locale],
    queryFn: () => notificationService.conversation(id),
  });
}

/**
 * Les messages précédents d'une conversation longue, chargés page par page au-dessus de la dernière (décision
 * 2026-12-09-conversation-par-pages-et-mes-offres), en remontant ; `more` : l'adresse servie avec la page ; remis à zéro pour
 * une autre.
 */
export function useOlderHistory(id: string, more: HistoryMore | null | undefined) {
  // Ce qui est chargé, pour quelle conversation : une autre repart de sa page ; `next` absent : le bouton de la page vaut.
  const [loaded, setLoaded] = useState<{ id: string; older: NotificationStep[]; next: HistoryMore | null } | null>(null);
  const [loading, setLoading] = useState(false);
  // Le défilement appelle `load` à chaque image : une page à la fois, même avant que l'état ne suive.
  const busy = useRef(false);
  // Les pages déjà chargées : une image entre la fin d'un chargement et le nouveau rendu rappelle `load` avec l'ancienne
  // adresse ; elle n'est pas rechargée (sinon ses messages en double, même clé).
  const fetched = useRef<{ id: string; links: Set<string> }>({ id, links: new Set() });
  const mine = loaded?.id === id ? loaded : null;
  const current = mine ? mine.next : (more ?? null);

  const load = useCallback(async () => {
    // Une autre conversation repart de zéro.
    if (fetched.current.id !== id) {
      fetched.current = { id, links: new Set() };
    }
    if (!current || busy.current || fetched.current.links.has(current.link)) {
      return;
    }
    busy.current = true;
    fetched.current.links.add(current.link);
    setLoading(true);
    try {
      const page = await notificationService.olderHistory(current.link);
      setLoaded((state) => {
        const kept = state?.id === id ? state.older : [];
        // Chaque message une fois, quoi qu'il arrive (une même clé casse la liste).
        const ids = new Set(kept.map((step) => step.id));

        return { id, older: [...page.history.filter((step) => !ids.has(step.id)), ...kept], next: page.history_more ?? null };
      });
    } catch {
      // Le bouton reste : le toucher réessaie.
      fetched.current.links.delete(current.link);
    } finally {
      busy.current = false;
      setLoading(false);
    }
  }, [current, id]);

  return { older: mine?.older ?? [], more: current, loading, load };
}
