import { fireEvent, render, screen } from '@testing-library/react-native';
import { useState } from 'react';

import { DropdownMenu } from '@/shared/components/DropdownMenu';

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
});
