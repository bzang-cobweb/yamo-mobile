// Route `/profile/code` : la page « Code de confirmation » de tout code du profil, ouverte par `verifyByCode` (un
// formulaire, une action de liste ou du menu du haut) ; l'écran vit dans la feature auth (décision
// 2026-11-28-app-page-du-code). Prioritaire sur `profile/[form]` (segment fixe).
import { CodeScreen } from '@/features/auth/screens/CodeScreen';

export default function ProfileCodeRoute() {
  return <CodeScreen />;
}
