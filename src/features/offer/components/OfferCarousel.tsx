import { router, type Href } from 'expo-router';
import { useState } from 'react';
import { SymbolView } from 'expo-symbols';
import { FlatList, Pressable, StyleSheet, View } from 'react-native';

import { ListSheet } from '@/features/list/components/ListSheet';
import { ITEM_LINK } from '@/features/list/services/ListService';
import type { ListItem } from '@/features/list/types';
import { showToast } from '@/shared/components/Toast';
import { useI18n } from '@/shared/i18n/I18nContext';
import { ThemedText } from '@/shared/theme/components/themed-text';
import { useTheme } from '@/shared/theme/hooks/use-theme';
import { Spacing } from '@/shared/theme/theme';

import { OfferCard } from './OfferCard';

type Props = {
  title: string;
  /** L'écran de la liste entière, ouvert par la flèche ; `null` : pas de flèche. */
  link: string | null;
  items: ListItem[];
  /** La largeur d'une carte : deux à l'écran (décision 2026-11-23-accueil-fleche-deux-cartes). */
  cardWidth: number;
  /** La liste entière dans un panneau, ses filtres déjà choisis, à la place de l'écran `link` (les annonces d'un membre,
   *  décision web 2026-12-19-annonces-du-membre-en-panneau). */
  sheet?: { list: string; filter: Record<string, string> } | null;
  testID: string;
};

/**
 * Un carrousel d'offres comme l'accueil : le titre, une flèche à droite qui ouvre la liste entière (servie), des cartes
 * qui défilent de côté, deux à l'écran. Celui de « Récemment consultés » (décision 2026-11-27-listes-de-favoris) et
 * celui des biens d'un membre (décision 2026-12-07-afficher-mes-biens).
 */
export function OfferCarousel({ title, link, items, cardWidth, sheet = null, testID }: Props) {
  const { t } = useI18n();
  const theme = useTheme();
  const [open, setOpen] = useState(false);

  return (
    <View style={styles.section} testID={testID}>
      <View style={styles.heading}>
        <ThemedText type="smallBold">{title}</ThemedText>
        {link !== null && ITEM_LINK.test(link) && (
          <Pressable
            accessibilityRole="link"
            accessibilityLabel={`${t('home.seeAll')} ${title}`}
            hitSlop={Spacing.two}
            testID={`${testID}-see-all`}
            onPress={() => (sheet ? setOpen(true) : router.push(link as Href))}>
            <SymbolView name={{ ios: 'arrow.right', android: 'arrow_forward', web: 'arrow_forward' }} tintColor={theme.text} size={20} />
          </Pressable>
        )}
      </View>
      <FlatList
        horizontal
        data={items}
        keyExtractor={(item) => item.id}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.row}
        snapToInterval={cardWidth + Spacing.two}
        decelerationRate="fast"
        renderItem={({ item }) => <OfferCard item={item} testIDPrefix={`${testID}-item`} style={{ width: cardWidth }} compact />}
      />
      {sheet && (
        <ListSheet
          visible={open}
          list={sheet.list}
          filter={sheet.filter}
          onClose={() => setOpen(false)}
          onDone={(message) => {
            setOpen(false);
            showToast(message);
          }}
          testID={`${testID}-sheet`}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: Spacing.two },
  heading: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: Spacing.four },
  row: { paddingHorizontal: Spacing.four, gap: Spacing.two },
});
