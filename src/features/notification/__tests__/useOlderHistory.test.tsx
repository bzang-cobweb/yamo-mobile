import { act, renderHook } from '@testing-library/react-native';

import { useOlderHistory } from '../hooks/useNotifications';
import { notificationService } from '../services/NotificationService';

jest.mock('@/shared/config', () => ({ API_URL: 'http://api.test' }));
jest.mock('@/features/auth/hooks/useAuth', () => ({ useAuth: () => ({ user: { id: 1 } }) }));
jest.mock('../services/NotificationService', () => ({ notificationService: { olderHistory: jest.fn() } }));

const olderHistory = notificationService.olderHistory as jest.Mock;
const step = (id: string) => ({ id, label: 'Message', actor: null, message: `Message ${id}`, created_at: '2026-12-01T10:00:00Z', stamp: '1 déc. 10:00' });

describe('useOlderHistory', () => {
  beforeEach(() => olderHistory.mockReset());

  it('ne recharge pas une page déjà chargée, même rappelé avec son ancienne adresse : chaque message une fois', async () => {
    olderHistory.mockResolvedValueOnce({ history: [step('1'), step('2')], history_more: { label: '', link: '/v1/conversations/c/history?before=1' } });
    const { result } = await renderHook(() => useOlderHistory('c', { label: '', link: '/v1/conversations/c/history?before=3' }));

    // Le défilement garde l'ancien `load` entre la fin du chargement et le nouveau rendu.
    const stale = result.current.load;
    await act(async () => {
      await stale();
    });
    await act(async () => {
      await stale();
    });

    expect(olderHistory).toHaveBeenCalledTimes(1);
    expect(result.current.older.map((item) => item.id)).toEqual(['1', '2']);
  });

  it('une page qui revient avec des messages déjà là ne les double pas', async () => {
    olderHistory
      .mockResolvedValueOnce({ history: [step('3'), step('4')], history_more: { label: '', link: '/v1/conversations/c/history?before=3' } })
      .mockResolvedValueOnce({ history: [step('2'), step('3')], history_more: null });
    const { result } = await renderHook(() => useOlderHistory('c', { label: '', link: '/v1/conversations/c/history?before=5' }));

    await act(async () => {
      await result.current.load();
    });
    await act(async () => {
      await result.current.load();
    });

    expect(result.current.older.map((item) => item.id)).toEqual(['2', '3', '4']);
  });
});
