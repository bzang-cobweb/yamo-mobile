// Route `/conversations/[uuid]` : la page d'une conversation (chantier 2026-12-08-conversations), la même que la page
// d'une notification d'un fil, servie par `GET /api/v1/conversations/{uuid}`.
import { useLocalSearchParams } from 'expo-router';

import { NotificationDetailScreen } from '@/features/notification/screens/NotificationDetailScreen';

export default function ConversationRoute() {
  const { uuid } = useLocalSearchParams<{ uuid: string }>();

  return <NotificationDetailScreen id={String(uuid)} source="conversation" />;
}
