import { fireEvent, render, screen } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

import { ActionHost } from '@/shared/components/ActionIcon';
import { I18nContext } from '@/shared/i18n/I18nContext';
import { TEST_I18N } from '@/shared/i18n/test-messages';

import { ListItemCard } from '../components/ListItemCard';
import type { ListItem } from '../types';

jest.mock('@/shared/config', () => ({ API_URL: 'http://api.test' }));
jest.mock('expo-router', () => ({ router: { push: jest.fn(), navigate: jest.fn() } }));

const flag = (label: string, record: string) => ({ label, style: 'default', confirm: null, submission: null, link: null, form: { form: 'offer.review.report', record }, opens_in: 'sheet', icon: { ios: 'flag', android: 'flag' } });
const item = {
  id: '7',
  title: 'demo.visiteur2',
  subtitle: null,
  layout: 'review',
  image_layout: 'avatar_inline',
  image: null,
  delete: null,
  rating: { average: 2, count: 1 },
  quote: 'Bruyant.',
  quote_full: true,
  quote_action: flag("Signaler l'avis", 'offer_review.7'),
  reply: { title: 'hote', date: '3 janvier 2027 10:30', text: 'Les travaux sont finis.', action: flag('Signaler la réponse', 'review_reply.4') },
} as unknown as ListItem;

describe('le drapeau de chaque texte d’un avis (décision web 2027-01-01-drapeau-par-texte)', () => {
  const onSheet = jest.fn();
  const show = (shown: ListItem) =>
    render(
      <QueryClientProvider client={new QueryClient()}>
        <I18nContext.Provider value={TEST_I18N}>
          <ActionHost onSheet={onSheet}>
            <ListItemCard item={shown} onAction={jest.fn()} />
          </ActionHost>
        </I18nContext.Provider>
      </QueryClientProvider>,
    );

  it('l’un signale l’avis, l’autre la réponse, chacun nommé pour un lecteur d’écran', async () => {
    await show(item);
    await fireEvent.press(screen.getByLabelText("Signaler l'avis"));
    await fireEvent.press(screen.getByLabelText('Signaler la réponse'));

    expect(onSheet.mock.calls.map(([link]) => link)).toEqual(['/forms/offer.review.report?record=offer_review.7', '/forms/offer.review.report?record=review_reply.4']);
  });

  it('la ligne qui n’ouvre rien laisse le lecteur d’écran atteindre ses drapeaux', async () => {
    await show(item);

    expect(screen.getByTestId('profile-list-item-7').props.accessible).toBe(false);
  });

  it('sans action servie, aucun drapeau', async () => {
    await show({ ...item, quote_action: null, reply: { title: 'Réponse', text: 'Oui.' } } as ListItem);

    expect(screen.queryByTestId('profile-list-flag-7')).toBeNull();
    expect(screen.queryByTestId('profile-list-reply-7-action')).toBeNull();
  });
});
