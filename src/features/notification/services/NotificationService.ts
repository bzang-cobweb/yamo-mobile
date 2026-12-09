import { apiClient, type ApiClient } from '@/shared/api/ApiClient';

import type { AppNotification, HistoryPage } from '../types';

/**
 * Les conversations du compte connecté (`/api/v1/conversations`, chantier 2026-12-08-conversations). Plus de
 * notifications en base ni d'onglet « Notifications » (décision 2026-12-09-contrat-sans-notifications).
 */
export class NotificationService {
  constructor(private readonly client: ApiClient = apiClient) {}

  /**
   * `GET /api/v1/conversations/{uuid}` — une de ses conversations, de la même forme que la page d'une notification
   * (chantier 2026-12-08-conversations) ; l'ouvrir la lit.
   */
  async conversation(uuid: string): Promise<AppNotification> {
    return (await this.client.get<{ data: AppNotification }>(`/v1/conversations/${encodeURIComponent(uuid)}`)).data;
  }

  /** La page des messages précédents d'une conversation, à l'adresse que sert son bouton (`history_more.link`). */
  async olderHistory(link: string): Promise<HistoryPage> {
    return (await this.client.get<{ data: HistoryPage }>(link)).data;
  }

  /** `GET /api/v1/conversations/unread-count` — ses messages non lus, toutes conversations (l'onglet « Messages »). */
  async conversationUnreadCount(): Promise<number> {
    return (await this.client.get<{ data: { unread: number } }>('/v1/conversations/unread-count')).data.unread;
  }
}

export const notificationService = new NotificationService();
