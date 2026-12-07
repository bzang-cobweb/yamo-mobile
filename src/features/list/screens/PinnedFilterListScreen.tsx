import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';

import { ProfileListScreen } from '@/features/auth/screens/ProfileListScreen';

import { setFilterValues, useListFilters } from '../utils/filters';

/**
 * Une liste servie ouverte sur une valeur de son filtre caché : une liste de favoris (`wishlist`), les biens d'un
 * membre (`member`). Le filtre est posé avant la première requête. Les filtres étant partagés par nom de liste, une
 * autre valeur ouverte entre-temps l'a changé : au retour sur l'écran, il est reposé, et les autres filtres repartent
 * de zéro ; un retour de l'écran des filtres de cette même liste les garde.
 */
export function PinnedFilterListScreen({ list, field, value }: { list: string; field: string; value: string }) {
  const [ready, setReady] = useState(false);
  const chosen = useListFilters(list).values[field];
  const current = useRef(chosen);
  // Mise à jour après le rendu, avant l'effet du retour sur l'écran, déclaré après.
  useEffect(() => {
    current.current = chosen;
  });

  useFocusEffect(
    useCallback(() => {
      if (current.current !== value) {
        setFilterValues(list, { [field]: value });
      }
      setReady(true);
    }, [list, field, value]),
  );

  return ready ? <ProfileListScreen list={list} /> : null;
}
