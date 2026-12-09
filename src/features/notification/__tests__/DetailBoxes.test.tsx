import { render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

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

  it('en tête, le récapitulatif avec sa pastille ; chacun à sa place (décision 2026-12-02-recapitulatif-demande)', async () => {
    const boxes = [
      { position: 'top' as const, title: 'Séjour du 24 nov. 2026 au 27 nov. 2026', tag: { label: 'Acceptée', tone: 'success' }, text: '2 voyageurs · 90 000 FCFA / jour' },
      { title: 'Votre avis', rating: 4, rating_text: '4' },
    ];
    const { rerender } = await render(<DetailBoxes boxes={boxes} position="top" />);
    expect(screen.getByTestId('notification-detail-box-top-0-tag')).toHaveTextContent('Acceptée');
    expect(screen.getByTestId('notification-detail-box-top-0-title')).toHaveTextContent('Séjour du 24 nov. 2026 au 27 nov. 2026');
    expect(screen.queryByText('Votre avis')).toBeNull();

    await rerender(<DetailBoxes boxes={boxes} />);
    expect(screen.getByText('Votre avis')).toBeTruthy();
    expect(screen.queryByText('Acceptée')).toBeNull();
  });

  it('centré et sans bordure quand le serveur le demande ; sinon bordé, à gauche (décision 2026-12-04-recapitulatif-centre-sans-bordure)', async () => {
    const { rerender } = await render(<DetailBoxes boxes={[{ position: 'top', title: 'Séjour', tag: { label: 'Acceptée', tone: 'success' }, text: '2 voyageurs', centered: true, bordered: false }]} position="top" />);
    expect(StyleSheet.flatten(screen.getByTestId('notification-detail-box-top-0').props.style)).toMatchObject({ borderWidth: 0, paddingTop: 0, alignItems: 'center' });
    expect(StyleSheet.flatten(screen.getByTestId('notification-detail-box-top-0-title').props.style)).toMatchObject({ textAlign: 'center' });
    expect(StyleSheet.flatten(screen.getByTestId('notification-detail-box-top-0-text').props.style)).toMatchObject({ textAlign: 'center' });

    await rerender(<DetailBoxes boxes={[{ position: 'top', title: 'Séjour' }]} position="top" />);
    expect(StyleSheet.flatten(screen.getByTestId('notification-detail-box-top-0').props.style)).toMatchObject({ borderWidth: 1 });
    expect(StyleSheet.flatten(screen.getByTestId('notification-detail-box-top-0').props.style).alignItems).toBeUndefined();
  });

  it('sur un fond quand le serveur le demande, sa marge intérieure gardée (décision 2026-12-04-encadre-sur-fond)', async () => {
    await render(<DetailBoxes boxes={[{ position: 'top', title: 'Séjour', centered: true, bordered: false, filled: true }]} position="top" />);
    const style = StyleSheet.flatten(screen.getByTestId('notification-detail-box-top-0').props.style);
    expect(style.backgroundColor).toBeTruthy();
    expect(style).toMatchObject({ borderWidth: 0, padding: 16 });
    expect(style.paddingTop).toBeUndefined();
  });

  it('près de la barre : d’un bord à l’autre de l’écran, coins droits (décision 2026-12-04-encadre-colle-a-la-barre)', async () => {
    await render(<DetailBoxes boxes={[{ position: 'top', title: 'Séjour', centered: true, bordered: false, filled: true, attached: true }]} position="top" />);
    expect(StyleSheet.flatten(screen.getByTestId('notification-detail-box-top-0').props.style)).toMatchObject({ marginHorizontal: -24, borderRadius: 0, paddingTop: 8, paddingBottom: 8 });
  });

  it('en ligne compacte : la pastille à gauche, le titre et le texte à droite, un trait dessous (décision 2026-12-04-encadre-ligne-compacte)', async () => {
    await render(<DetailBoxes boxes={[{ position: 'top', title: '3 mois · 13 500 FCFA', text: 'Référence STAY-2RKZHE', tag: { label: 'En attente de paiement', tone: 'warning' }, layout: 'inline', attached: true }]} position="top" />);
    const style = StyleSheet.flatten(screen.getByTestId('notification-detail-box-top-0').props.style);
    expect(style).toMatchObject({ flexDirection: 'row', marginHorizontal: -24 });
    expect(style.borderBottomWidth).toBeGreaterThan(0);
    expect(style.backgroundColor).toBeUndefined();
    expect(screen.getByTestId('notification-detail-box-top-0-title')).toHaveTextContent('3 mois · 13 500 FCFA');
    expect(screen.getByTestId('notification-detail-box-top-0-text')).toHaveTextContent('Référence STAY-2RKZHE');
    expect(screen.getByTestId('notification-detail-box-top-0-tag')).toHaveTextContent('En attente de paiement');
    // La pastille d'abord, à gauche ; le titre aligné à droite.
    const json = JSON.stringify(screen.toJSON());
    expect(json.indexOf('notification-detail-box-top-0-tag-box')).toBeLessThan(json.indexOf('notification-detail-box-top-0-title'));
    expect(StyleSheet.flatten(screen.getByTestId('notification-detail-box-top-0-title').props.style)).toMatchObject({ textAlign: 'right' });
    // La pastille centrée en hauteur sur l'encadré.
    expect(StyleSheet.flatten(screen.getByTestId('notification-detail-box-top-0-tag-box').props.style)).toMatchObject({ alignSelf: 'center' });
  });

  it('le statut seul : ni titre ni texte, pas de ligne vide (décision 2026-12-04-encadre-statut-seul)', async () => {
    await render(<DetailBoxes boxes={[{ position: 'top', title: '', tag: { label: 'Acceptée', tone: 'success' }, text: null, centered: true, bordered: false, filled: true }]} position="top" />);
    expect(screen.getByTestId('notification-detail-box-top-0-tag')).toHaveTextContent('Acceptée');
    expect(screen.queryByTestId('notification-detail-box-top-0-title')).toBeNull();
    expect(screen.queryByTestId('notification-detail-box-top-0-text')).toBeNull();
  });

  it('à la taille de son contenu, sans marge intérieure (décision 2026-12-04-encadre-statut-seul)', async () => {
    await render(<DetailBoxes boxes={[{ position: 'top', title: '', tag: { label: 'Acceptée', tone: 'success' }, centered: true, bordered: false, attached: true, fit: true }]} position="top" />);
    expect(StyleSheet.flatten(screen.getByTestId('notification-detail-box-top-0').props.style)).toMatchObject({ alignSelf: 'center', padding: 0, paddingTop: 0, paddingBottom: 0, marginHorizontal: 0 });
  });

  it('à la taille de son contenu, sur un fond : une petite marge pour que le fond se voie (décision 2026-12-04-encadre-statut-seul)', async () => {
    await render(<DetailBoxes boxes={[{ position: 'top', title: '', tag: { label: 'Acceptée', tone: 'success' }, centered: true, bordered: false, attached: true, fit: true, filled: true }]} position="top" />);
    const style = StyleSheet.flatten(screen.getByTestId('notification-detail-box-top-0').props.style);
    expect(style).toMatchObject({ alignSelf: 'center', paddingHorizontal: 0, paddingTop: 4, paddingBottom: 4 });
    expect(style.backgroundColor).toBeTruthy();
  });

  it('servi sans fond (`filled: false`) : le statut flotte seul, aucun fond en haut (décision web 2026-12-09-statut-sans-fond)', async () => {
    await render(<DetailBoxes boxes={[{ position: 'top', title: '', tag: { label: 'Terminée', tone: 'neutral' }, centered: true, bordered: false, attached: true, fit: true, filled: false }]} position="top" />);
    const style = StyleSheet.flatten(screen.getByTestId('notification-detail-box-top-0').props.style);
    expect(style.backgroundColor).toBeUndefined();
  });

  it('en haut sans `filled` servi : le fond de la page, pour que les bulles ne se voient pas au travers', async () => {
    await render(<DetailBoxes boxes={[{ position: 'top', title: 'Séjour', centered: true, bordered: false }]} position="top" />);
    expect(StyleSheet.flatten(screen.getByTestId('notification-detail-box-top-0').props.style).backgroundColor).toBeTruthy();
  });
});
