// Ancienne route `/profile/[form]`, gardée pour les liens déjà envoyés (une notification reçue avant le renommage) : le
// même formulaire à `/forms/[form]` (décision web 2026-12-19-routes-forms-et-pages).
import { Redirect, useLocalSearchParams } from 'expo-router';

export default function LegacyFormRoute() {
  const params = useLocalSearchParams<{ form: string } & Record<string, string>>();

  return <Redirect href={{ pathname: '/forms/[form]', params }} />;
}
