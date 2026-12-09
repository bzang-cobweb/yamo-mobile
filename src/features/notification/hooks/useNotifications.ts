import { useInfiniteQuery, useQuery, useQueryClient, type InfiniteData } from '@tanstack/react-query';
import { useCallback, useState } from 'react';

import { useAuth } from '@/features/auth/hooks/useAuth';
import type { FormValues } from '@/features/form/types';
import { useI18n } from '@/shared/i18n/I18nContext';

import { notificationService } from '../services/NotificationService';
import type { AppNotification, HistoryMore, NotificationPage, NotificationStep } from '../types';

const UNREAD_KEY = ['notifications', 'unread'];
const LIST_KEY = ['notifications', 'list'];
const DETAIL_KEY = ['notifications', 'detail'];

/** Le nombre de non lues du compte connecté (la pastille de l'onglet). */
export function useUnreadCount() {
  const { user } = useAuth();

  return useQuery({ queryKey: [...UNREAD_KEY, user?.id], queryFn: () => notificationService.unreadCount(), enabled: user !== null });
}

/** Ses messages non lus (la pastille de l'onglet « Messages », chantier 2026-12-08-conversations). */
export function useConversationUnreadCount() {
  const { user } = useAuth();

  return useQuery({ queryKey: ['conversations', 'unread', user?.id], queryFn: () => notificationService.conversationUnreadCount(), enabled: user !== null });
}

/** Marquer une notification lue : tout de suite à l'écran (liste et page), puis par l'API, puis la pastille. */
export function useMarkRead() {
  const queryClient = useQueryClient();

  return useCallback(
    async (id: string) => {
      queryClient.setQueriesData<InfiniteData<NotificationPage, string | null>>({ queryKey: LIST_KEY }, (data) =>
        data ? { ...data, pages: data.pages.map((page) => ({ ...page, items: page.items.map((item) => (item.id === id ? { ...item, read: true } : item)) })) } : data,
      );
      queryClient.setQueriesData<AppNotification>({ queryKey: DETAIL_KEY }, (item) => (item && item.id === id ? { ...item, read: true } : item));
      await notificationService.read(id);
      await queryClient.invalidateQueries({ queryKey: UNREAD_KEY });
    },
    [queryClient],
  );
}

/** Une notification, pour sa page. */
export function useNotification(id: string, source: 'notification' | 'conversation' = 'notification') {
  const { locale } = useI18n();

  return useQuery({
    queryKey: [...DETAIL_KEY, source, id, locale],
    // Une conversation (chantier 2026-12-08-conversations) : la même page, lue à son ouverture par le serveur.
    queryFn: () => (source === 'conversation' ? notificationService.conversation(id) : notificationService.get(id)),
  });
}

/**
 * La liste par pages (la plus récente en tête), restreinte à la recherche et aux
 * filtres, rechargée quand la langue change ;
 * marquer lue une notification, ou toutes, met à jour la liste et la pastille.
 */
export function useNotifications(search = '', filters: FormValues = {}) {
  const { locale } = useI18n();
  const queryClient = useQueryClient();
  const queryKey = [...LIST_KEY, locale, search.trim(), filters];

  const query = useInfiniteQuery({
    queryKey,
    queryFn: ({ pageParam }) => notificationService.list(pageParam, search, filters),
    initialPageParam: null as string | null,
    getNextPageParam: (last: NotificationPage) => last.next_cursor ?? undefined,
    placeholderData: (previous) => previous,
    select: (data: InfiniteData<NotificationPage, string | null>) => ({
      items: data.pages.flatMap((page) => page.items),
      filters: data.pages[0]?.filters ?? [],
      count: data.pages[0]?.count ?? null,
      title: data.pages[0]?.title ?? null,
    }),
  });

  const refreshCount = useCallback(() => queryClient.invalidateQueries({ queryKey: UNREAD_KEY }), [queryClient]);
  const markRead = useMarkRead();

  const markAllRead = useCallback(async () => {
    queryClient.setQueriesData<InfiniteData<NotificationPage, string | null>>({ queryKey: LIST_KEY }, (data) =>
      data ? { ...data, pages: data.pages.map((page) => ({ ...page, items: page.items.map((item) => ({ ...item, read: true })) })) } : data,
    );
    await notificationService.readAll();
    await refreshCount();
  }, [queryClient, refreshCount]);

  return { ...query, markRead, markAllRead, refreshCount };
}

/**
 * Les messages précédents d'une conversation longue, chargés page par page au-dessus de la dernière (décision
 * 2026-12-09-conversation-par-pages-et-mes-offres) ; `more` : le bouton servi avec la page ; remis à zéro pour une autre.
 */
export function useOlderHistory(id: string, more: HistoryMore | null | undefined) {
  // Ce qui est chargé, pour quelle conversation : une autre repart de sa page ; `next` absent : le bouton de la page vaut.
  const [loaded, setLoaded] = useState<{ id: string; older: NotificationStep[]; next: HistoryMore | null } | null>(null);
  const [loading, setLoading] = useState(false);
  const mine = loaded?.id === id ? loaded : null;
  const current = mine ? mine.next : (more ?? null);

  const load = useCallback(async () => {
    if (!current || loading) {
      return;
    }
    setLoading(true);
    try {
      const page = await notificationService.olderHistory(current.link);
      setLoaded((state) => ({ id, older: [...page.history, ...(state?.id === id ? state.older : [])], next: page.history_more ?? null }));
    } catch {
      // Le bouton reste : le toucher réessaie.
    } finally {
      setLoading(false);
    }
  }, [current, loading, id]);

  return { older: mine?.older ?? [], more: current, loading, load };
}
