// Route `/pages/[page]` : une page servie, nommée par le menu de l'API (`offer.23`, `partner.4.subscription`, `pack.60` ;
// décisions 2026-11-27-menu-profil-icones-sous-menus et web 2026-12-19-routes-forms-et-pages) ; l'écran vit dans la
// feature auth.
import { useLocalSearchParams } from 'expo-router';

import { ProfileSubMenuScreen } from '@/features/auth/screens/ProfileSubMenuScreen';

export default function PageRoute() {
  const { page } = useLocalSearchParams<{ page: string }>();

  return <ProfileSubMenuScreen key={page} menu={page} />;
}
