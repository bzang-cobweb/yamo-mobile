import { onlineManager } from '@tanstack/react-query';
import { addNetworkStateListener, getNetworkStateAsync, useNetworkState, type NetworkState } from 'expo-network';
import { useEffect, useSyncExternalStore } from 'react';

/**
 * L'appareil a-t-il internet ? Tant que l'état n'est pas connu (`undefined`), on le
 * suppose en ligne : l'écran hors ligne ne clignote pas au démarrage.
 */
export function isOnline(state: Pick<NetworkState, 'isConnected' | 'isInternetReachable'>): boolean {
  return state.isConnected !== false && state.isInternetReachable !== false;
}

/**
 * Le retour d'internet constaté par « Réessayer » (`recheckNetwork`), quand le système ne l'a pas signalé lui-même (le
 * simulateur iOS, parfois un téléphone, reste « hors ligne » après une coupure) ; oublié au prochain changement signalé.
 */
let rechecked = false;
const recheckListeners = new Set<() => void>();

function setRechecked(value: boolean): void {
  if (rechecked !== value) {
    rechecked = value;
    recheckListeners.forEach((listener) => listener());
  }
}

function subscribeRechecked(listener: () => void): () => void {
  recheckListeners.add(listener);

  return () => recheckListeners.delete(listener);
}

/**
 * Redemande au système l'état réel du réseau (« Réessayer ») : de nouveau en ligne, l'écran hors ligne disparaît et les
 * requêtes en pause reprennent ; toujours hors ligne, rien ne change. Rend vrai s'il est en ligne.
 */
export async function recheckNetwork(): Promise<boolean> {
  const online = isOnline(await getNetworkStateAsync().catch(() => ({ isConnected: false })));
  if (online) {
    setRechecked(true);
    onlineManager.setOnline(true);
  }

  return online;
}

/** État de la connexion, mis à jour à chaque changement ; ou le retour constaté par « Réessayer ». */
export function useIsOnline(): boolean {
  const state = useNetworkState();
  const recheckedOnline = useSyncExternalStore(subscribeRechecked, () => rechecked);
  // Un nouveau changement signalé par le système l'emporte sur le constat de « Réessayer ».
  useEffect(() => {
    setRechecked(false);
  }, [state.isConnected, state.isInternetReachable]);

  return recheckedOnline || isOnline(state);
}

/**
 * Relie la file de requêtes à l'état du réseau : hors ligne, les requêtes sont mises
 * en attente ; au retour d'internet, elles reprennent d'elles-mêmes.
 */
export function bindQueriesToNetwork(): void {
  onlineManager.setEventListener((setOnline) => {
    const subscription = addNetworkStateListener((state) => setOnline(isOnline(state)));

    return () => subscription.remove();
  });
}
