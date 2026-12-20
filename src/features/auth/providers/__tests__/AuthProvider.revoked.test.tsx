import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react-native';
import { Text } from 'react-native';

import { ApiError } from '@/shared/api/errors';

import { useAuth } from '../../hooks/useAuth';
import { profileService } from '../../services/ProfileService';
import { clearToken } from '../../utils/token-storage';
import { AuthProvider } from '../AuthProvider';

jest.mock('@/shared/config', () => ({ API_URL: 'http://api.test' }));
jest.mock('expo-localization', () => ({ useLocales: () => [{ languageTag: 'fr-CH' }] }));
jest.mock('@/shared/i18n/locale-storage', () => ({ readChosenLocale: jest.fn().mockResolvedValue(null), saveChosenLocale: jest.fn() }));
jest.mock('../../utils/token-storage', () => ({
  readToken: jest.fn().mockResolvedValue('jeton'),
  saveToken: jest.fn(),
  clearToken: jest.fn().mockResolvedValue(undefined),
}));
jest.mock('../../utils/last-sign-in', () => ({ forgetLastSignInIfChanged: jest.fn() }));
jest.mock('@/shared/services/LocaleService', () => ({
  localeService: { list: jest.fn().mockResolvedValue({ data: [{ code: 'fr', label: 'Français' }], default: 'fr' }) },
}));
jest.mock('@/shared/services/MessageService', () => ({ messageService: { get: jest.fn().mockResolvedValue({ locale: 'fr', messages: {} }) } }));
jest.mock('../../services/ProfileService', () => ({ profileService: { get: jest.fn() } }));

const profile = profileService.get as jest.Mock;

/** Un écran quelconque dont la requête échoue avec `status`. */
function Probe({ status }: { status: number }) {
  const { user } = useAuth();
  useQuery({ queryKey: ['autre-ecran'], queryFn: () => Promise.reject(new ApiError(status, 'refusé')), enabled: user !== null, retry: false });

  return <Text testID="user">{user ? 'connecté' : 'invité'}</Text>;
}

async function renderProvider(status: number) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  await render(
    <QueryClientProvider client={client}>
      <AuthProvider>
        <Probe status={status} />
      </AuthProvider>
    </QueryClientProvider>,
  );
}

describe('AuthProvider : session refusée en cours de route (contrat 2026-12-20-suspension-et-suite-des-signalements)', () => {
  beforeEach(() => jest.clearAllMocks());

  it("un 401 sur n'importe quel écran relit le compte et, refusé, ramène à la connexion", async () => {
    // Le compte se lit une fois au démarrage, puis la session est fermée par le serveur (compte suspendu).
    profile.mockResolvedValueOnce({ id: 1, locale: 'fr' }).mockRejectedValue(new ApiError(401, 'Unauthenticated.'));

    await renderProvider(401);

    // Le compte relu après le 401, refusé à son tour : le jeton est oublié.
    await waitFor(() => expect(clearToken).toHaveBeenCalled());
    expect(profile).toHaveBeenCalledTimes(2);
    await waitFor(() => expect(screen.getByTestId('user')).toHaveTextContent('invité'));
  });

  it('un 403 (refus sur une ressource) ne déconnecte pas', async () => {
    profile.mockResolvedValue({ id: 1, locale: 'fr' });

    await renderProvider(403);

    await waitFor(() => expect(screen.getByTestId('user')).toHaveTextContent('connecté'));
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(screen.getByTestId('user')).toHaveTextContent('connecté');
    expect(profile).toHaveBeenCalledTimes(1);
    expect(clearToken).not.toHaveBeenCalled();
  });
});
