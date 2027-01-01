import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { Dimensions, StyleSheet, Text } from 'react-native';

import { I18nContext } from '@/shared/i18n/I18nContext';
import { TEST_I18N } from '@/shared/i18n/test-messages';
import { MaxContentWidth, Spacing } from '@/shared/theme/theme';

import { closeSheets } from '../SheetStack';
import { BottomSheet, SHEET_COLUMN_FROM, SheetLayer } from '../BottomSheet';

jest.mock('@/shared/config', () => ({ API_URL: 'http://api.test' }));
jest.mock('expo-symbols', () => ({ SymbolView: () => null }));
jest.mock('react-native-safe-area-context', () => ({
  SafeAreaProvider: ({ children }: { children: React.ReactNode }) => children,
  useSafeAreaInsets: () => ({ top: 62, right: 0, bottom: 34, left: 0 }),
}));

async function show(props: { fitContent?: boolean; closable?: boolean; onClose?: () => void; title?: string; subtitle?: string | null } = {}) {
  const onClose = props.onClose ?? jest.fn();
  await render(
    <I18nContext.Provider value={TEST_I18N}>
      <BottomSheet visible title={props.title ?? 'Filtres'} subtitle={props.subtitle ?? null} onClose={onClose} fitContent={props.fitContent} closable={props.closable} overlay={<Text testID="overlay">Bandeau</Text>} testID="sheet">
        <Text testID="body">Contenu</Text>
      </BottomSheet>
    </I18nContext.Provider>,
  );

  return onClose;
}

describe('BottomSheet (décision 2026-11-26-bottom-sheet)', () => {
  it('un sous-titre servi sous le titre, en gris ; sans, rien (décision web 2026-12-13-panneau-sous-titre)', async () => {
    await show({ title: 'Devenir membre', subtitle: 'Expire le 27 déc. 2026' });
    expect(screen.getByTestId('sheet-subtitle')).toHaveTextContent('Expire le 27 déc. 2026');
    await show({ title: 'Filtres' });
    expect(screen.queryByTestId('sheet-subtitle')).toBeNull();
  });

  it('avec un titre, une bordure sous la barre ; sans titre, aucune (décision web 2026-12-13-panneau-sans-titre)', async () => {
    await show();
    expect(StyleSheet.flatten(screen.getByTestId('sheet-header').props.style).borderBottomWidth).toBe(1);
    await show({ title: '' });
    expect(StyleSheet.flatten(screen.getAllByTestId('sheet-header').at(-1)?.props.style).borderBottomWidth).toBe(0);
  });


  it('avant une page, tous les panneaux affichés se ferment, le dernier d’abord (contrat web 2027-01-01-signaler-un-avis)', async () => {
    const closed: string[] = [];
    const sheet = (name: string, visible: boolean) => (
      <BottomSheet visible={visible} title={name} onClose={() => closed.push(name)} testID={name}>
        <Text>{name}</Text>
      </BottomSheet>
    );
    const view = (top: boolean) => (
      <I18nContext.Provider value={TEST_I18N}>
        {sheet('membre', true)}
        {sheet('avis', top)}
        {sheet('fermé', false)}
      </I18nContext.Provider>
    );
    const { rerender } = await render(view(true));
    closeSheets();
    expect(closed).toEqual(['avis', 'membre']);

    await rerender(view(false));
    closeSheets();
    expect(closed).toEqual(['avis', 'membre', 'membre']);
  });

  it('par défaut, à sa taille maximale : toute la fenêtre sous une bande en haut, le contenu remplit la place', async () => {
    await show();

    expect(StyleSheet.flatten(screen.getByTestId('sheet').props.style)).toMatchObject({ flex: 1, paddingBottom: 34, borderTopLeftRadius: 20 });
    // Un écran d'au moins 600 points (750 dans les tests) : une colonne centrée, de la largeur du contenu des écrans
    // (décision 2026-11-26-sheet-bar).
    expect(Dimensions.get('window').width).toBeGreaterThanOrEqual(SHEET_COLUMN_FROM);
    expect(StyleSheet.flatten(screen.getByTestId('sheet').props.style)).toMatchObject({ width: '100%', maxWidth: MaxContentWidth / 2, alignSelf: 'center' });
    expect(StyleSheet.flatten(screen.getByTestId('sheet-content').props.style)).toMatchObject({ flex: 1 });
    expect(screen.getByTestId('body')).toHaveTextContent('Contenu');
    expect(screen.getByTestId('overlay')).toBeTruthy();
    expect(screen.getByText('Filtres')).toBeTruthy();
  });

  it('à la taille du contenu, jusqu’à la taille maximale', async () => {
    await show({ fitContent: true });

    const style = StyleSheet.flatten(screen.getByTestId('sheet').props.style);
    expect(style).toMatchObject({ marginTop: 'auto', flexShrink: 1 });
    expect(style.flex).toBeUndefined();
    expect(StyleSheet.flatten(screen.getByTestId('sheet-content').props.style)).toMatchObject({ flexShrink: 1 });
  });

  it('une bande du fond en haut : la barre d’état et une marge', async () => {
    await show();

    expect(StyleSheet.flatten(screen.getByTestId('sheet').parent?.props.style)).toMatchObject({ paddingTop: 62 + Spacing.four });
  });

  it('la croix et le fond ferment le panneau', async () => {
    const onClose = await show();

    await fireEvent.press(screen.getByTestId('sheet-close'));
    await fireEvent.press(screen.getByTestId('sheet-backdrop'));
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it('sans titre : l’en-tête garde la croix, sans flèche ; avec `onBack`, la flèche à gauche revient', async () => {
    const onBack = jest.fn();
    await render(
      <I18nContext.Provider value={TEST_I18N}>
        <BottomSheet visible onClose={jest.fn()} testID="sheet">
          <Text>Contenu</Text>
        </BottomSheet>
      </I18nContext.Provider>,
    );
    expect(screen.queryByTestId('sheet-heading')).toBeNull();
    expect(screen.queryByTestId('sheet-back')).toBeNull();
    expect(screen.getByTestId('sheet-close')).toBeTruthy();

    await render(
      <I18nContext.Provider value={TEST_I18N}>
        <BottomSheet visible title="Se connecter" onBack={onBack} onClose={jest.fn()} testID="sheet">
          <Text>Contenu</Text>
        </BottomSheet>
      </I18nContext.Provider>,
    );
    expect(screen.getByTestId('sheet-heading')).toHaveTextContent('Se connecter');
    const back = screen.getByTestId('sheet-back');
    expect(back).toHaveProp('accessibilityLabel', 'Retour');
    // À gauche : avant le titre dans l'en-tête.
    expect(screen.getByTestId('sheet-header').children[0]).toBe(back);
    await fireEvent.press(back);
    expect(onBack).toHaveBeenCalledTimes(1);
  });

  it('sans croix (`closable` faux) : il se ferme en touchant à côté (décision 2026-12-01-sans-croix-servi)', async () => {
    const onClose = await show({ closable: false });

    expect(screen.queryByTestId('sheet-close')).toBeNull();
    await fireEvent.press(screen.getByTestId('sheet-backdrop'));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('une couche (`SheetLayer`) monte du bas ; fermée, elle ne reçoit plus les touchers, redescend, puis le dit (décision 2026-12-01-couche-animee)', async () => {
    const onHidden = jest.fn();
    const layer = (visible: boolean) => (
      <I18nContext.Provider value={TEST_I18N}>
        <SheetLayer visible={visible} onHidden={onHidden} title="Créer une liste" onClose={jest.fn()} testID="layer">
          <Text testID="layer-body">Contenu</Text>
        </SheetLayer>
      </I18nContext.Provider>
    );
    const translateY = () => StyleSheet.flatten(screen.getByTestId('layer-layer').props.style).transform?.[0]?.translateY;
    await render(layer(true));

    // Elle part du bas de l'écran (l'animation, native, la monte ensuite).
    expect(screen.getByTestId('layer-layer').props.pointerEvents).toBe('auto');
    expect(translateY()).toBeGreaterThan(0);

    await screen.rerender(layer(false));

    expect(screen.getByTestId('layer-layer').props.pointerEvents).toBe('none');
    await waitFor(() => expect(onHidden).toHaveBeenCalledTimes(1));
  });
});
