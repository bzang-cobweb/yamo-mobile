import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import { TEST_I18N } from '@/shared/i18n/test-messages';
import { I18nContext } from '@/shared/i18n/I18nContext';

import { FormReview } from '../components/FormReview';

// Le formulaire ouvert par une icône de l'avis : testé dans `ReviewActions.test.tsx`.
jest.mock('@/shared/config', () => ({ API_URL: 'http://api.test' }));
jest.mock('../components/FormSheet', () => ({ FormSheet: () => null }));

describe('FormReview (un avis à lire dans un formulaire servi, décision web 2026-12-10-avis-lecture-carte)', () => {
  const show = (review: Parameters<typeof FormReview>[0]['review']) =>
    render(
      <QueryClientProvider client={new QueryClient()}>
        <I18nContext.Provider value={TEST_I18N}>
          <FormReview review={review} />
        </I18nContext.Provider>
      </QueryClientProvider>,
    );

  it('les étoiles, la note et la date sur une ligne, puis le texte en entier, en italique', async () => {
    await show({ rating: 4.8, date: '9 déc. 2026', text: 'Très respectueuse des lieux.' });

    expect(screen.getByTestId('form-review-stars')).toBeTruthy();
    expect(screen.getByTestId('form-review-rating')).toHaveTextContent('(4,8)');
    expect(screen.getByTestId('form-review-date')).toHaveTextContent('· 9 déc. 2026');
    expect(screen.getByTestId('form-review-text')).toHaveTextContent('Très respectueuse des lieux.');
    expect(screen.getByTestId('form-review-text').props.numberOfLines).toBeUndefined();
    expect(StyleSheet.flatten(screen.getByTestId('form-review-text').props.style)).toMatchObject({ fontStyle: 'italic' });
  });

  it('la réponse dessous : le nom de son auteur, la date sous lui, petite, puis le texte en entier (décision web 2027-01-01-reponse-signee-du-nom)', async () => {
    await show({ rating: 2, text: 'Bruyant.', reply: { title: 'hote', date: '3 janvier 2027 10:30', text: 'Les travaux sont finis.' } });

    expect(screen.getByText('hote')).toBeTruthy();
    expect(screen.getByTestId('form-review-reply-date')).toHaveTextContent('3 janvier 2027 10:30');
    expect(StyleSheet.flatten(screen.getByTestId('form-review-reply-date').props.style)).toMatchObject({ fontSize: 12, lineHeight: 16 });
    expect(screen.getByText('Les travaux sont finis.')).toBeTruthy();
  });

  it('sans texte ni date : seulement les étoiles et la note', async () => {
    await show({ rating: 5 });

    expect(screen.getByTestId('form-review-rating')).toHaveTextContent('(5)');
    expect(screen.queryByTestId('form-review-date')).toBeNull();
    expect(screen.queryByTestId('form-review-text')).toBeNull();
  });
});
