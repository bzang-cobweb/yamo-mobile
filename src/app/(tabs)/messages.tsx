// Route `/messages` (onglet « Messages », chantier 2026-12-08-conversations, décision
// 2026-12-08-onglets-messages-notifications) : la liste servie `conversations`, une carte par conversation, la plus
// active en tête ; une carte ouvre `/conversations/[uuid]`. Un visiteur y voit une invitation à se connecter.
import { GuestTab } from '@/features/auth/components/GuestTab';
import { useAuth } from '@/features/auth/hooks/useAuth';
import { ProfileListScreen } from '@/features/auth/screens/ProfileListScreen';

export default function MessagesTab() {
  const { user, t } = useAuth();

  if (user === null) {
    return <GuestTab title={t('tabs.messages')} subtitle={t('auth.guest.notificationsSubtitle')} message={t('auth.guest.notifications')} testID="guest-messages" />;
  }

  return <ProfileListScreen list="conversations" bare />;
}
