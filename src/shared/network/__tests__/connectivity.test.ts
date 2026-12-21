import { onlineManager } from '@tanstack/react-query';
import { act, renderHook } from '@testing-library/react-native';
import { getNetworkStateAsync, useNetworkState } from 'expo-network';

import { isOnline, recheckNetwork, useIsOnline } from '../connectivity';

jest.mock('expo-network', () => ({ addNetworkStateListener: jest.fn(), useNetworkState: jest.fn(), getNetworkStateAsync: jest.fn() }));

const mockState = useNetworkState as jest.Mock;
const mockCheck = getNetworkStateAsync as jest.Mock;

describe('isOnline', () => {
  it('en ligne seulement si connecté et internet joignable', () => {
    expect(isOnline({ isConnected: true, isInternetReachable: true })).toBe(true);
    expect(isOnline({ isConnected: false, isInternetReachable: false })).toBe(false);
    expect(isOnline({ isConnected: true, isInternetReachable: false })).toBe(false);
  });

  it("tant que l'état est inconnu, suppose en ligne (pas de clignotement au démarrage)", () => {
    expect(isOnline({})).toBe(true);
    expect(isOnline({ isConnected: true })).toBe(true);
  });
});

describe('« Réessayer » : le système ne signale pas toujours le retour d’internet', () => {
  it('le réseau revenu sans signal : « Réessayer » le constate, l’écran hors ligne part, les requêtes reprennent', async () => {
    mockState.mockReturnValue({ isConnected: true, isInternetReachable: false });
    onlineManager.setOnline(false);
    const { result } = await renderHook(() => useIsOnline());
    expect(result.current).toBe(false);

    mockCheck.mockResolvedValue({ isConnected: true, isInternetReachable: true });
    let online = false;
    await act(async () => {
      online = await recheckNetwork();
    });

    expect(online).toBe(true);
    expect(result.current).toBe(true);
    expect(onlineManager.isOnline()).toBe(true);
  });

  it('toujours hors ligne : rien ne change', async () => {
    mockState.mockReturnValue({ isConnected: false, isInternetReachable: false });
    const { result } = await renderHook(() => useIsOnline());

    mockCheck.mockResolvedValue({ isConnected: false, isInternetReachable: false });
    let online = true;
    await act(async () => {
      online = await recheckNetwork();
    });

    expect(online).toBe(false);
    expect(result.current).toBe(false);
  });

  it('un nouveau changement signalé par le système l’emporte ensuite', async () => {
    mockState.mockReturnValue({ isConnected: true, isInternetReachable: false });
    const { result, rerender } = await renderHook(() => useIsOnline());
    mockCheck.mockResolvedValue({ isConnected: true, isInternetReachable: true });
    await act(async () => {
      await recheckNetwork();
    });
    expect(result.current).toBe(true);

    mockState.mockReturnValue({ isConnected: false, isInternetReachable: false });
    await act(async () => rerender({}));

    expect(result.current).toBe(false);
  });
});
