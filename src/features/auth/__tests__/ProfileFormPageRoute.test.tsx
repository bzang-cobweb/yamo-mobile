import { render } from '@testing-library/react-native';

import ProfileFormPageRoute from '@/app/profile/page/[form]';

const mockParams: Record<string, string> = {};
const mockCalls: Record<string, unknown>[] = [];

jest.mock('expo-router', () => ({ useLocalSearchParams: () => mockParams }));
jest.mock('@/features/auth/screens/ProfileFormScreen', () => ({
  ProfileFormScreen: (props: Record<string, unknown>) => {
    mockCalls.push(props);

    return null;
  },
}));

describe('la route /profile/page/[form]', () => {
  beforeEach(() => {
    mockCalls.length = 0;
    for (const key of Object.keys(mockParams)) {
      delete mockParams[key];
    }
  });

  it('ouvre le formulaire en page avec son enregistrement, comme la modale (décision web 2026-12-17-abonnement-partenaire-toujours-en-page)', async () => {
    Object.assign(mockParams, { form: 'subscription.extend', record: 'partner.10' });
    await render(<ProfileFormPageRoute />);

    expect(mockCalls[0]).toEqual(expect.objectContaining({ form: 'subscription.extend', record: 'partner.10', page: true, params: undefined }));
  });

  it('sans enregistrement, le formulaire seul', async () => {
    Object.assign(mockParams, { form: 'notifications' });
    await render(<ProfileFormPageRoute />);

    expect(mockCalls[0]).toEqual(expect.objectContaining({ form: 'notifications', record: undefined, page: true }));
  });
});
