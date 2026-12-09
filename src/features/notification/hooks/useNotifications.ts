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
  const mine = loaded?.id === id ? loaded : null;
  const current = mine ? mine.next : (more ?? null);

  const load = useCallback(async () => {
    if (!current || busy.current) {
      return;
    }
    busy.current = true;
    setLoading(true);
    try {
      const page = await notificationService.olderHistory(current.link);
      setLoaded((state) => ({ id, older: [...page.history, ...(state?.id === id ? state.older : [])], next: page.history_more ?? null }));
    } catch {
      // Le bouton reste : le toucher réessaie.
    } finally {
      busy.current = false;
      setLoading(false);
    }
  }, [current, id]);

  return { older: mine?.older ?? [], more: current, loading, load };
}
