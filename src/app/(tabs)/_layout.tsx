import { usePathname, useSegments } from 'expo-router';
import { useEffect } from 'react';
import { AppState, StyleSheet, View } from 'react-native';
import { Tabs } from 'expo-router/js-tabs';
import { Image } from 'expo-image';
import { SymbolView } from 'expo-symbols';

import { useProfileAttention } from '@/features/auth/hooks/useProfileAttention';
import { useConversationUnreadCount } from '@/features/notification/hooks/useNotifications';
import { AppTopBar } from '@/features/welcome/components/AppTopBar';
import { useI18n } from '@/shared/i18n/I18nContext';
import { useTheme } from '@/shared/theme/hooks/use-theme';

/**
 * Pour un utilisateur connecté : barre fixe en haut sur l'écran racine de chaque onglet, pas sur les formulaires du
 * profil : le logo et le pays sur l'Accueil et la Recherche, le titre de la page sur les autres (décision
 * 2026-12-01-barre-du-haut-par-onglet) ; menu fixe en bas, Accueil (écran par défaut),
 * Recherche, l'onglet à l'icône du logo (réservations, favoris, offres, partenaires), Messages (avec la pastille des non lus) et Profil ; plus d'onglet Notifications (décision 2026-12-09-contrat-sans-notifications). Icônes seules ; leur nom, servi par l'API, est annoncé aux lecteurs
 * d'écran. Les formulaires du profil (`app/profile/[form].tsx`) s'ouvrent hors des
 * onglets, par-dessus ; les listes du profil gardent le menu.
 */
/** L'icône de l'onglet `space` : le s à toit du logo, au repos et ouvert. */
const SPACE_ICON = require('../../../assets/images/tabIcons/stay-onglet.svg');
const SPACE_ICON_FOCUSED = require('../../../assets/images/tabIcons/stay-onglet-actif.svg');

export default function TabsLayout() {
  const { t } = useI18n();
  const theme = useTheme();
  // `/lists/[list]` : une liste servie, sans barre du haut ; elle
  // affiche son propre en-tête avec le bouton retour.
  const segments = useSegments();
  const inSubPage = segments.length > 2;
  // Ses messages non lus : la pastille de l'onglet « Messages » (chantier 2026-12-08-conversations), redemandée à chaque
  // changement d'écran (retour sur un onglet, d'une liste…).
  const pathname = usePathname();
  const messagesQuery = useConversationUnreadCount();
  const unreadMessages = messagesQuery.data ?? 0;
  const { refetch: refetchMessages } = messagesQuery;
  // Ce qui l'attend dans le menu de son espace (« Avis à donner ») : un point sur l'onglet à l'icône du logo, où sont ces
  // liens, redemandé comme celui des messages (décision web 2026-12-09-avis-sans-conversation).
  const attentionQuery = useProfileAttention();
  const spaceAttention = attentionQuery.data ?? 0;
  const { refetch: refetchAttention } = attentionQuery;

  useEffect(() => {
    void refetchMessages();
    void refetchAttention();
  }, [pathname, refetchMessages, refetchAttention]);

  // L'app revenue au premier plan : la pastille aussi.
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        void refetchMessages();
        void refetchAttention();
      }
    });

    return () => subscription.remove();
  }, [refetchMessages, refetchAttention]);

  return (
    <Tabs
      screenOptions={{
        header: () => <AppTopBar />,
        tabBarShowLabel: false,
        tabBarActiveTintColor: theme.primary,
        // La zone de contenu reste sur le fond du thème (blanc), pas le gris de la navigation
        // (décision 2026-11-19-fond-blanc-filtres).
        sceneStyle: { backgroundColor: theme.background },
      }}>
      <Tabs.Screen
        name="index"
        options={{
          title: t('tabs.home'),
          tabBarAccessibilityLabel: t('tabs.home'),
          tabBarButtonTestID: 'tab-home',
          tabBarIcon: ({ color, size, focused }) => (
            <SymbolView
              name={{ ios: focused ? 'house.fill' : 'house', android: 'home', web: 'home' }}
              tintColor={color}
              size={size}
            />
          ),
        }}
      />
      {/* Recherche, avant les notifications : les offres, leur recherche et leurs filtres (décision
          2026-11-23-onglet-recherche). */}
      <Tabs.Screen
        name="search"
        options={{
          title: t('tabs.search'),
          tabBarAccessibilityLabel: t('tabs.search'),
          tabBarButtonTestID: 'tab-search',
          tabBarIcon: ({ color, size }) => (
            <SymbolView name={{ ios: 'magnifyingglass', android: 'search', web: 'search' }} tintColor={color} size={size} />
          ),
        }}
      />
      {/* L'onglet à l'icône du logo, le s à toit, après Recherche (demande du 2026-12-01) : le menu servi `space`
          (réservations, favoris, offres, partenaires), sorti du profil. Trait fin au repos, plus épais ouvert, teinté
          comme les symboles des autres onglets. */}
      <Tabs.Screen
        name="space"
        options={{
          title: t('tabs.space'),
          // Le titre de la page, sans logo ni pays (décision 2026-12-01-barre-du-haut-par-onglet).
          header: () => <AppTopBar title={t('tabs.space')} />,
          tabBarAccessibilityLabel: spaceAttention > 0 ? `${t('tabs.space')}, ${t('notifications.unread')}` : t('tabs.space'),
          tabBarButtonTestID: 'tab-space',
          tabBarIcon: ({ color, size, focused }) => (
            <View>
              <Image
                testID="tab-space-icon"
                source={focused ? SPACE_ICON_FOCUSED : SPACE_ICON}
                tintColor={String(color)}
                style={{ width: size, height: size }}
                contentFit="contain"
              />
              {/* Ce qui l'y attend (« Avis à donner ») : un point, comme celui des messages. */}
              {spaceAttention > 0 && (
                <View testID="tab-space-dot" style={[styles.dot, { backgroundColor: theme.primary, borderColor: theme.background }]} />
              )}
            </View>
          ),
        }}
      />
      {/* Messages, avant Notifications : une carte par conversation, la pastille dès qu'un message n'est pas lu (chantier
          2026-12-08-conversations, décision 2026-12-08-onglets-messages-notifications). */}
      <Tabs.Screen
        name="messages"
        options={{
          title: t('tabs.messages'),
          header: () => <AppTopBar title={t('tabs.messages')} />,
          tabBarAccessibilityLabel: unreadMessages > 0 ? `${t('tabs.messages')}, ${t('notifications.unread')}` : t('tabs.messages'),
          tabBarButtonTestID: 'tab-messages',
          tabBarIcon: ({ color, size, focused }) => (
            <View>
              <SymbolView
                name={{ ios: focused ? 'bubble.left.and.bubble.right.fill' : 'bubble.left.and.bubble.right', android: 'forum', web: 'forum' }}
                tintColor={color}
                size={size}
              />
              {unreadMessages > 0 && (
                <View testID="tab-messages-dot" style={[styles.dot, { backgroundColor: theme.primary, borderColor: theme.background }]} />
              )}
            </View>
          ),
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: t('tabs.profile'),
          // Le titre de la page, sans logo ni pays (décision 2026-12-01-barre-du-haut-par-onglet).
          header: () => <AppTopBar title={t('tabs.profile')} />,
          tabBarAccessibilityLabel: t('tabs.profile'),
          tabBarButtonTestID: 'tab-profile',
          // Toucher l'onglet Profil depuis une liste revient au profil.
          popToTopOnBlur: true,
          headerShown: !inSubPage,
          tabBarIcon: ({ color, size, focused }) => (
            <SymbolView
              name={{ ios: focused ? 'person.fill' : 'person', android: 'person', web: 'person' }}
              tintColor={color}
              size={size}
            />
          ),
        }}
      />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  // Un point de 10, bordé du fond pour se détacher de la cloche.
  dot: { position: 'absolute', top: 0, right: 0, width: 10, height: 10, borderRadius: 5, borderWidth: 1.5 },
});
