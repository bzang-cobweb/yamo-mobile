import { render, screen } from '@testing-library/react-native';

import { DetailBoxes } from '../components/DetailBoxes';

describe('DetailBoxes : les encadrés servis sous la conversation (décision 2026-12-02-avis-encadre-demande)', () => {
  it('un titre, des étoiles et la note, un texte, une date', async () => {
    await render(<DetailBoxes boxes={[{ title: 'Votre avis', rating: 3.9, rating_text: '3,9', text: 'Merci, c’était génial !', stamp: '2 déc. 2026' }]} />);

    expect(screen.getByTestId('notification-detail-box-0-title')).toHaveTextContent('Votre avis');
    expect(screen.getByTestId('notification-detail-box-0-stars')).toBeTruthy();
    expect(screen.getByText('3,9')).toBeTruthy();
    expect(screen.getByTestId('notification-detail-box-0-text')).toHaveTextContent('Merci, c’était génial !');
    expect(screen.getByText('2 déc. 2026')).toBeTruthy();
  });

  it('sans note ni texte : le titre seul ; sans encadré : rien', async () => {
    const { rerender } = await render(<DetailBoxes boxes={[{ title: 'Note' }]} />);
    expect(screen.queryByTestId('notification-detail-box-0-stars')).toBeNull();
    expect(screen.queryByTestId('notification-detail-box-0-text')).toBeNull();

    await rerender(<DetailBoxes boxes={[]} />);
    expect(screen.queryByTestId('notification-detail-boxes')).toBeNull();
  });
});
