import { act, renderHook } from '@testing-library/react-native';
import { router } from 'expo-router';
import type { PropsWithChildren } from 'react';

import type { ListItemAction } from '@/features/list/types';
import { SheetStackContext } from '@/shared/components/SheetStack';
import { I18nContext } from '@/shared/i18n/I18nContext';
import { TEST_I18N } from '@/shared/i18n/test-messages';
import { resetServedSheets, servedSheets } from '@/shared/navigation/served';

import { useItemActions } from '../hooks/useItemActions';

jest.mock('@/shared/config', () => ({ API_URL: 'http://api.test' }));
jest.mock('expo-router', () => ({ router: { push: jest.fn(), navigate: jest.fn() } }));

const SEE = { key: 'see', label: 'Voir mon signalement', link: '/conversations/abc', opens_in: 'page' } as unknown as ListItemAction;
const REPORT = { key: 'report', label: "Signaler l'avis", form: { form: 'offer.review.report', record: 'offer_review.7' }, opens_in: 'sheet' } as unknown as ListItemAction;

describe('useItemActions depuis une liste en panneau (contrat web 2027-01-01-signaler-un-avis)', () => {
  const close = jest.fn();
  const wrapper = ({ children }: PropsWithChildren) => (
    <I18nContext.Provider value={TEST_I18N}>
      <SheetStackContext.Provider value={{ back: jest.fn(), cover: jest.fn(), menu: jest.fn(), close }}>{children}</SheetStackContext.Provider>
    </I18nContext.Provider>
  );

  const press = async (action: ListItemAction) => {
    const { result } = await renderHook(() => useItemActions({ onDone: jest.fn() }), { wrapper });
    const hook = result.current as unknown as { press?: (action: ListItemAction) => void } | ((action: ListItemAction) => void);
    await act(async () => {
      (typeof hook === 'function' ? hook : hook.press!)(action);
    });
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    await act(async () => resetServedSheets());
  });

  it("une page ferme d'abord le panneau : elle s'ouvrait derrière lui", async () => {
    await press(SEE);

    expect(close).toHaveBeenCalledTimes(1);
    expect(router.push).toHaveBeenCalledWith('/conversations/abc');
  });

  it('un formulaire en panneau laisse la liste ouverte dessous', async () => {
    await press(REPORT);

    expect(close).not.toHaveBeenCalled();
    expect(servedSheets()).toHaveLength(1);
  });
});
