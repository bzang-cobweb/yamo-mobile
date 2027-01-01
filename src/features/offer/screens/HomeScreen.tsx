import { router, useFocusEffect } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, RefreshControl, ScrollView, StyleSheet, useWindowDimensions, View, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';

import { chooseFilter, setFilterValues } from '@/features/list/utils/filters';
import { PartnersStrip } from '@/features/partner/components/PartnersStrip';
import { usePartners } from '@/features/partner/hooks/usePartners';
import { NetworkError } from '@/shared/api/errors';
import { useI18n } from '@/shared/i18n/I18nContext';
import type { SeenTarget } from '@/shared/seen/SeenTracker';
import { SeenViewport, SeenViewportContext, useGridSeen, useListSeen } from '@/shared/seen/useSeen';
import { ThemedText } from '@/shared/theme/components/themed-text';
import { ThemedView } from '@/shared/theme/components/themed-view';
import { useTheme } from '@/shared/theme/hooks/use-theme';
import { MaxContentWidth, Spacing } from '@/shared/theme/theme';

import { OfferCard } from '../components/OfferCard';
import { OfferCarousel } from '../components/OfferCarousel';
import { useHomeCarousels, useHomeFeatured, useHomeFeaturedSeen } from '../hooks/useHomeCarousels';
import { useHomeRecent } from '../hooks/useHomeRecent';
import type { HomeCarousel } from '../types';
import type { ListItem } from '@/features/list/types';
import { BROWSE_LIST } from './BrowseScreen';

/** Deux cartes côte à côte à l'écran (décision 2026-11-23-accueil-deux-cartes). */
const VISIBLE_CARDS = 2;


/**
 * L'accueil d'un membre connecté (décision 2026-11-23-accueil-carrousels-par-ville) : en tête, ses « Récemment
 * consultés » (décision 2026-11-27-listes-de-favoris), puis « À la une », puis un carrousel par ville, le
 * nom de la ville au-dessus, 10 offres tirées au hasard qui défilent de côté, deux à l'écran, en cartes comme la recherche.
 * Tirer vers le bas fait un nouveau tirage.
 */
export function HomeScreen() {
  const { t } = useI18n();
  const query = useHomeCarousels();
  // En haut, avant les villes (décision 2026-11-25-bloc-a-la-une).
  const featured = useHomeFeatured().data ?? [];
  const featuredSeen = useHomeFeaturedSeen().data ?? null;
  // L'espace des partenaires, en bas (décision 2026-11-23-module-partenaires) ; sans eux, l'accueil reste.
  const partners = usePartners();
  // Avant « À la une », pour un membre connecté qui a ouvert des fiches (décision 2026-11-27-listes-de-favoris) ;
  // rechargé à chaque retour sur l'accueil.
  const recentQuery = useHomeRecent();
  const recent = recentQuery.data ?? null;
  const { reload: refetchRecent } = recentQuery;
  // La partie de l'accueil à l'écran : seules les cartes qui y sont comptent une vue (décision web 2026-12-20-vues-reelles).
  const [viewport] = useState(() => new SeenViewport());
  // Chaque tirage reçu du serveur (une réponse de l'accueil, des partenaires) recompte ses cartes, une fois : jamais plus
  // de vues que d'apparitions (décision web 2026-12-20-apparitions-et-vues). Revenir sur l'onglet sans nouveau tirage ne
  // recompte rien.
  const round = query.dataUpdatedAt;
  const scroll = useRef({ top: 0, height: 0 });
  useFocusEffect(
    useCallback(() => {
      void refetchRecent();
      viewport.set(scroll.current.top, scroll.current.height);

      // Un autre onglet : plus rien de l'accueil n'est vu.
      return () => viewport.hide();
    }, [refetchRecent, viewport]),
  );
  function onScroll(event: NativeSyntheticEvent<NativeScrollEvent>) {
    scroll.current = { top: event.nativeEvent.contentOffset.y, height: event.nativeEvent.layoutMeasurement.height };
    viewport.set(scroll.current.top, scroll.current.height);
  }
  const [refreshing, setRefreshing] = useState(false);
  const { width } = useWindowDimensions();
  // La largeur utile, moins les marges et l'espace entre les cartes, partagée en deux.
  const cardWidth = (Math.min(width, MaxContentWidth / 2) - 2 * Spacing.four - (VISIBLE_CARDS - 1) * Spacing.two) / VISIBLE_CARDS;

  /** « Voir tout » : la recherche, filtrée sur la région seule (décisions 2026-11-23-accueil-voir-tout et 2026-11-25-region-de-l-adresse). */
  function seeAll(filter: Record<string, string>) {
    setFilterValues(BROWSE_LIST, filter);
    router.navigate('/search');
  }

  /**
   * Une offre ouverte depuis le carrousel d'une région : la recherche reprend cette région, ses autres filtres restent
   * et la ville s'efface si la région change (décision 2026-11-25-carte-choisit-region).
   */
  function chooseRegion(filter: Record<string, string>) {
    Object.entries(filter).forEach(([field, value]) => chooseFilter(BROWSE_LIST, field, value));
  }

  async function refresh() {
    setRefreshing(true);
    try {
      await Promise.all([query.refetch(), partners.refetch(), refetchRecent()]);
    } finally {
      setRefreshing(false);
    }
  }

  if (query.isPending) {
    return (
      <ThemedView style={styles.center}>
        <ActivityIndicator accessibilityLabel={t('list.loading')} />
      </ThemedView>
    );
  }

  if (query.isError) {
    return (
      <ThemedView style={styles.center}>
        <ThemedText themeColor="textSecondary">{query.error instanceof NetworkError ? t('offline.message') : t('error.unknown')}</ThemedText>
        <Pressable accessibilityRole="button" testID="home-retry" onPress={() => query.refetch()}>
          <ThemedText type="linkPrimary">{t('form.retry')}</ThemedText>
        </Pressable>
      </ThemedView>
    );
  }

  return (
    <SeenViewportContext.Provider value={viewport}>
      <ScrollView
        testID="home-screen"
        contentContainerStyle={styles.content}
        onScroll={onScroll}
        scrollEventThrottle={100}
        onLayout={(event) => {
          scroll.current = { ...scroll.current, height: event.nativeEvent.layout.height };
          viewport.set(scroll.current.top, scroll.current.height);
        }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void refresh()} />}>
        {featured.length > 0 && <FeaturedBlock items={featured} seen={featuredSeen} cardWidth={cardWidth} round={round} />}
        {query.data.map((carousel) => (
          <RegionCarousel key={carousel.title} carousel={carousel} cardWidth={cardWidth} round={round} onSeeAll={() => seeAll(carousel.filter)} onOpen={() => chooseRegion(carousel.filter)} />
        ))}
        {recent && recent.items.length > 0 && (
          // Les dernières fiches ouvertes, qui défilent de côté comme une région ; la flèche ouvre la liste entière. Juste
          // avant les partenaires (décision 2026-12-18-accueil-recents-avant-partenaires).
          <OfferCarousel title={recent.title} link={recent.link} target={{ link: recent.link, opens_in: recent.opens_in ?? null }} items={recent.items} cardWidth={cardWidth} testID="home-recent" />
        )}
        <PartnersStrip partners={partners.data?.partners ?? []} become={partners.data?.become ?? null} seen={partners.data?.seen ?? null} round={partners.dataUpdatedAt} />
      </ScrollView>
    </SeenViewportContext.Provider>
  );
}

/** Les identifiants d'un tirage : un nouveau tirage recompte ses cartes. */
function drawOf(items: readonly ListItem[]): string {
  return items.map((item) => item.id).join(',');
}

/** Un tirage reçu (`round`, l'heure de la réponse) et ses cartes : l'un ou l'autre change, les cartes recomptent. */
function displayOf(items: readonly ListItem[], round: number): string {
  return `${round}:${drawOf(items)}`;
}

/**
 * Le bloc « À la une » : pas un carrousel, les cartes des villes, deux par ligne, toutes visibles (décision
 * 2026-11-25-bloc-a-la-une). Chaque carte compte une vue quand elle est à l'écran (décision web 2026-12-20-vues-reelles).
 */
function FeaturedBlock({ items, seen, cardWidth, round }: { items: ListItem[]; seen: SeenTarget | null; cardWidth: number; round: number }) {
  const { t } = useI18n();
  const { onSectionLayout, onGridLayout, onCardLayout } = useGridSeen(seen, displayOf(items, round));

  return (
    <View style={styles.section} testID="home-featured" onLayout={onSectionLayout}>
      <View style={styles.heading}>
        <ThemedText type="smallBold">{t('home.featured')}</ThemedText>
      </View>
      <View style={styles.grid} testID="home-featured-grid" onLayout={onGridLayout}>
        {items.map((item) => (
          <View key={item.id} onLayout={onCardLayout(item.id)}>
            <OfferCard item={item} testIDPrefix="home-featured-item" style={[styles.gridCard, { width: cardWidth }]} compact />
          </View>
        ))}
      </View>
    </View>
  );
}

type RegionCarouselProps = { carousel: HomeCarousel; cardWidth: number; round: number; onSeeAll: () => void; onOpen: () => void };

/**
 * Le carrousel d'une région : son nom, la flèche « Voir tout », ses cartes qui défilent de côté. Une carte compte une
 * vue quand elle apparaît, le carrousel à l'écran (décision web 2026-12-20-vues-reelles).
 */
function RegionCarousel({ carousel, cardWidth, round, onSeeAll, onOpen }: RegionCarouselProps) {
  const { t } = useI18n();
  const theme = useTheme();
  const draw = drawOf(carousel.items);
  const { onLayout, flatList } = useListSeen(carousel.seen, displayOf(carousel.items, round));

  return (
    <View style={styles.section} testID={`home-carousel-${carousel.title}`} onLayout={onLayout}>
      <View style={styles.heading}>
        <ThemedText type="smallBold">{carousel.title}</ThemedText>
        <Pressable accessibilityRole="link" accessibilityLabel={`${t('home.seeAll')} ${carousel.title}`} hitSlop={Spacing.two} testID={`home-see-all-${carousel.title}`} onPress={onSeeAll}>
          {/* Une flèche, sans texte ; « Voir tout » reste annoncé aux lecteurs d'écran (décision 2026-11-23-accueil-fleche). */}
          <SymbolView name={{ ios: 'arrow.right', android: 'arrow_forward', web: 'arrow_forward' }} tintColor={theme.text} size={20} />
        </Pressable>
      </View>
      <FlatList
        // Un nouveau tirage repart du début : une liste horizontale garde sinon sa position de défilement, et le
        // nouveau tirage s'affichait décalé d'une carte (décision 2026-11-23-accueil-fleche-deux-cartes).
        key={draw}
        testID={`home-carousel-${carousel.title}-list`}
        horizontal
        data={carousel.items}
        keyExtractor={(item) => item.id}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.row}
        // Défile carte par carte.
        snapToInterval={cardWidth + Spacing.two}
        decelerationRate="fast"
        {...flatList}
        // Ouvrir une offre d'une région : la recherche reprend cette région (décision 2026-11-25-carte-choisit-region).
        renderItem={({ item }) => <OfferCard item={item} testIDPrefix="home-item" style={{ width: cardWidth }} compact onOpen={onOpen} />}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: Spacing.two, padding: Spacing.four },
  content: { width: '100%', maxWidth: MaxContentWidth / 2, alignSelf: 'center', paddingVertical: Spacing.four, gap: Spacing.four },
  section: { gap: Spacing.two },
  heading: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: Spacing.four },
  row: { paddingHorizontal: Spacing.four, gap: Spacing.two },
  grid: { flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: Spacing.four, gap: Spacing.two },
  // La carte remplit son cadre (celui des vues comptées), étiré à la hauteur de la rangée : deux cartes côte à côte, même hauteur.
  gridCard: { flexGrow: 1 },
});
