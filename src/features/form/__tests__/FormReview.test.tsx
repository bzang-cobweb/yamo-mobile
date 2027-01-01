import { render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import { TEST_I18N } from '@/shared/i18n/test-messages';
import { I18nContext } from '@/shared/i18n/I18nContext';

import { FormReview } from '../components/FormReview';

describe('FormReview (un avis à lire dans un formulaire servi, décision web 2026-12-10-avis-lecture-carte)', () => {
  it('les étoiles, la note entre parenthèses et la date sur une ligne ; le texte en entier, en italique', async () => {
    await render(
      <I18nContext.Provider value={TEST_I18N}>
        <FormReview review={{ rating: 4.8, date: '9 déc. 2026', text: 'Très respectueuse des lieux.' }} />
      </I18nContext.Provider>,
    );

    expect(screen.getByTestId('form-review-stars')).toBeTruthy();
    expect(screen.getByTestId('form-review-rating')).toHaveTextContent('(4,8)');
    expect(screen.getByTestId('form-review-date')).toHaveTextContent('· 9 déc. 2026');
    expect(screen.getByTestId('form-review-text')).toHaveTextContent('Très respectueuse des lieux.');
    expect(screen.getByTestId('form-review-text').props.numberOfLines).toBeUndefined();
    expect(StyleSheet.flatten(screen.getByTestId('form-review-text').props.style)).toMatchObject({ fontStyle: 'italic' });
  });

  it('la réponse servie sous le texte, en entier (contrat web 2026-12-29-repondre-publiquement-a-un-avis)', async () => {
    await render(
      <I18nContext.Provider value={TEST_I18N}>
        <FormReview review={{ rating: 2, text: 'Bruyant.', reply: { title: "Réponse de l'annonceur · 3 janv. 2027", text: 'Les travaux sont finis.' } }} />
      </I18nContext.Provider>,
    );

    expect(screen.getByTestId('form-review-reply')).toHaveTextContent("Réponse de l'annonceur · 3 janv. 2027Les travaux sont finis.");
  });

  it('sans texte ni date : seulement les étoiles et la note', async () => {
    await render(
      <I18nContext.Provider value={TEST_I18N}>
        <FormReview review={{ rating: 5 }} />
      </I18nContext.Provider>,
    );

    expect(screen.getByTestId('form-review-rating')).toHaveTextContent('(5)');
    expect(screen.queryByTestId('form-review-date')).toBeNull();
    expect(screen.queryByTestId('form-review-text')).toBeNull();
  });
});
