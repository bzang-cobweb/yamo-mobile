import { render, screen } from '@testing-library/react-native';

import { TEST_I18N } from '@/shared/i18n/test-messages';
import { I18nContext } from '@/shared/i18n/I18nContext';

import { ReviewRow } from '../components/OfferReviews';
import type { OfferReview } from '../types';

jest.mock('@/shared/config', () => ({ API_URL: 'http://api.test' }));
jest.mock('expo-symbols', () => ({ SymbolView: () => null }));

const review: OfferReview = { id: '1', author: 'paul.etoa', rating: 5, comment: 'Parfait.', created_at: null, date: '17 déc. 2026' } as OfferReview;

async function show(value: OfferReview) {
  await render(
    <I18nContext.Provider value={TEST_I18N}>
      <ReviewRow review={value} />
    </I18nContext.Provider>,
  );
}

describe('ReviewRow (décision web 2026-12-20-avis-avatar)', () => {
  it('sans photo servie : l’icône d’une personne, à gauche du prénom', async () => {
    await show(review);

    expect(screen.getByTestId('avatar-icon')).toBeTruthy();
    expect(screen.queryByTestId('avatar-image')).toBeNull();
    expect(screen.getByText('paul.etoa')).toBeTruthy();
  });

  it('comme sur la page d’un membre : la date sous le prénom, la note après les étoiles, le commentaire sur une ligne (décision web 2026-12-20-avis-comme-le-profil)', async () => {
    await show(review);

    expect(screen.getByTestId('offer-review-date')).toHaveTextContent('17 déc. 2026');
    expect(screen.getByTestId('offer-review-rating-value')).toHaveTextContent('(5)');
    const comment = screen.getByTestId('offer-review-comment');
    expect(comment).toHaveTextContent('Parfait.');
    expect(comment.props.numberOfLines).toBe(1);
  });

  it('avec sa photo : sa photo', async () => {
    await show({ ...review, author_photo: 'http://api.test/avatar.jpg' });

    expect(screen.getByTestId('avatar-image').props.source).toEqual([{ uri: 'http://api.test/avatar.jpg' }]);
  });
});
