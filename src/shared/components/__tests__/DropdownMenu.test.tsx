import { fireEvent, render, screen, within } from '@testing-library/react-native';
import { useState } from 'react';

import { BottomSheet } from '@/shared/components/BottomSheet';
import { DropdownMenu } from '@/shared/components/DropdownMenu';
import { I18nContext } from '@/shared/i18n/I18nContext';
import { TEST_I18N } from '@/shared/i18n/test-messages';

jest.mock('react-native-safe-area-context', () => jest.requireActual('react-native-safe-area-context/jest/mock').default);

/** Le menu ⋮, ouvert : un toucher ailleurs le ferme sans rien déclencher (décision 2026-12-03-menu-se-ferme-partout). */
function Menu({ onEdit }: { onEdit: () => void }) {
  const [open, setOpen] = useState(false);

  return <DropdownMenu entries={[{ key: 'edit', label: 'Modifier', onPress: onEdit }]} open={open} onOpenChange={setOpen} accessibilityLabel="Actions" testID="menu" />;
}

describe('DropdownMenu', () => {
  it('ouvert, un toucher sur le fond le ferme sans déclencher d’entrée ; une entrée le ferme puis s’exécute', async () => {
    const onEdit = jest.fn();
    await render(<Menu onEdit={onEdit} />);

    expect(screen.queryByTestId('menu-list')).toBeNull();
    await fireEvent.press(screen.getByTestId('menu-toggle'));
    expect(screen.getByTestId('menu-list')).toBeTruthy();

    await fireEvent.press(screen.getByTestId('menu-backdrop', { includeHiddenElements: true }));
    expect(screen.queryByTestId('menu-list')).toBeNull();
    expect(onEdit).not.toHaveBeenCalled();

    await fireEvent.press(screen.getByTestId('menu-toggle'));
    await fireEvent.press(screen.getByTestId('menu-edit'));
    expect(screen.queryByTestId('menu-list')).toBeNull();
    expect(onEdit).toHaveBeenCalledTimes(1);
  });

  it('dans un panneau, ses entrées sont dans la fenêtre du panneau : une seule à fermer', async () => {
    const onEdit = jest.fn();
    await render(
      <I18nContext.Provider value={TEST_I18N}>
        <BottomSheet visible title="Avis" onClose={jest.fn()}>
          <Menu onEdit={onEdit} />
        </BottomSheet>
      </I18nContext.Provider>,
    );

    await fireEvent.press(screen.getByTestId('menu-toggle'));
    expect(screen.getByTestId('menu-list')).toBeTruthy();
    expect(within(screen.getByTestId('menu')).queryByTestId('menu-list')).toBeNull();

    await fireEvent.press(screen.getByTestId('menu-backdrop', { includeHiddenElements: true }));
    expect(screen.queryByTestId('menu-list')).toBeNull();
    await fireEvent.press(screen.getByTestId('menu-toggle'));
    await fireEvent.press(screen.getByTestId('menu-edit'));
    expect(screen.queryByTestId('menu-list')).toBeNull();
    expect(onEdit).toHaveBeenCalledTimes(1);
  });

  it('dans un panneau, le retour d’Android ferme le menu, puis le panneau', async () => {
    const onClose = jest.fn();
    await render(
      <I18nContext.Provider value={TEST_I18N}>
        <BottomSheet visible title="Avis" onClose={onClose}>
          <Menu onEdit={jest.fn()} />
        </BottomSheet>
      </I18nContext.Provider>,
    );
    const back = () => fireEvent(screen.getByTestId('menu-toggle'), 'requestClose');

    await fireEvent.press(screen.getByTestId('menu-toggle'));
    await back();
    expect(screen.queryByTestId('menu-list')).toBeNull();
    expect(onClose).not.toHaveBeenCalled();
    await back();
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
