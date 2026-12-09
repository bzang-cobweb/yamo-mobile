import type { ApiClient } from '@/shared/api/ApiClient';

import { NotificationService } from '../services/NotificationService';

jest.mock('@/shared/config', () => ({ API_URL: 'http://api.test' }));

describe('NotificationService', () => {
  it('une conversation, ses messages précédents, ses non lus (décision 2026-12-09-contrat-sans-notifications)', async () => {
    const client = {
      get: jest
        .fn()
        .mockResolvedValueOnce({ data: { id: 'c 1' } })
        .mockResolvedValueOnce({ data: { history: [], history_more: null } })
        .mockResolvedValueOnce({ data: { unread: 3 } }),
    };
    const service = new NotificationService(client as unknown as ApiClient);

    await service.conversation('c 1');
    expect(client.get).toHaveBeenCalledWith('/v1/conversations/c%201');
    await service.olderHistory('/v1/conversations/c1/history?before=5');
    expect(client.get).toHaveBeenCalledWith('/v1/conversations/c1/history?before=5');
    expect(await service.conversationUnreadCount()).toBe(3);
  });
});
