// Ancienne route `/profile/menu/[menu]`, gardée pour les liens déjà envoyés : la même page à `/pages/[page]` (décision
// web 2026-12-19-routes-forms-et-pages).
import { Redirect, useLocalSearchParams } from 'expo-router';

export default function LegacyPageRoute() {
  const { menu } = useLocalSearchParams<{ menu: string }>();

  return <Redirect href={{ pathname: '/pages/[page]', params: { page: menu } }} />;
}
