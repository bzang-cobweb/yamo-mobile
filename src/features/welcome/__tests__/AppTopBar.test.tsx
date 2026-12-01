import { render, screen } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

import { CountryContext, type CountryContextValue } from '@/features/country/context/CountryContext';
import { TEST_I18N } from '@/shared/i18n/test-messages';
import { I18nContext } from '@/shared/i18n/I18nContext';

import { AppTopBar } from '../components/AppTopBar';

jest.mock('@/shared/config', () => ({ API_URL: 'http://api.test' }));
jest.mock('@/features/welcome/hooks/useApplication', () => ({ useApplication: () => ({ data: { name: 'Nom servi' } }) }));
jest.mock('expo-symbols', () => ({ SymbolView: () => null }));
jest.mock('expo-image', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');

  return { Image: View };
});
jest.mock('react-native-safe-area-context', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');

  return { SafeAreaView: View };
});
jest.mock('@/shared/services/LocaleService', () => ({
  localeService: {
    list: () =>
      Promise.resolve({
        data: [
          { code: 'fr', label: 'Français' },
          { code: 'en', label: 'English' },
        ],
        default: 'fr',
      }),
  },
}));

const CAMEROON = { code: 'CM', name: 'Cameroun', native_name: 'Cameroun', flag: '🇨🇲', currency: 'XAF', dial_code: '+237' };

async function renderBar(title?: string) {
  const country = { country: CAMEROON, countries: [CAMEROON] } as unknown as CountryContextValue;
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });

  await render(
    <QueryClientProvider client={client}>
      <I18nContext.Provider value={TEST_I18N}>
        <CountryContext.Provider value={country}>
          <AppTopBar title={title} />
        </CountryContext.Provider>
      </I18nContext.Provider>
    </QueryClientProvider>,
  );
}

describe('AppTopBar', () => {
  it('le logo (lu sous le nom servi par l’API) et le drapeau, sans langue (elle est en bas de l’accueil)', async () => {
    await renderBar();

    expect(screen.getByTestId('app-top-bar-logo').props.accessibilityLabel).toBe('Nom servi');
    expect(screen.getByText('🇨🇲')).toBeTruthy();
    expect(screen.queryByTestId('locale-switcher')).toBeNull();
  });

  it('avec un titre (« Mon espace », Notifications, Profil) : le titre seul, sans logo ni pays (décision 2026-12-01-barre-du-haut-par-onglet)', async () => {
    await renderBar('Notifications');

    expect(screen.getByTestId('app-top-bar-title')).toHaveTextContent('Notifications');
    expect(screen.queryByTestId('app-top-bar-logo')).toBeNull();
    expect(screen.queryByText('🇨🇲')).toBeNull();
  });
});
