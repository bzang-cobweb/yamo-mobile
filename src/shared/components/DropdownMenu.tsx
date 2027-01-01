import { SymbolView } from 'expo-symbols';
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { Modal, Pressable, StyleSheet, View, useWindowDimensions, type StyleProp, type ViewStyle } from 'react-native';

import { useSheetStack } from '@/shared/components/SheetStack';
import { ERROR_COLOR } from '@/shared/theme/colors';
import { ThemedText } from '@/shared/theme/components/themed-text';
import { useTheme } from '@/shared/theme/hooks/use-theme';
import { Spacing } from '@/shared/theme/theme';

export type DropdownMenuEntry = {
  key: string;
  label: string;
  /** Une action qui retire ou détruit : en rouge. */
  danger?: boolean;
  onPress: () => void;
};

type Props = {
  entries: DropdownMenuEntry[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Ce que lit l'accessibilité sur le bouton (« Actions Studio »). */
  accessibilityLabel: string;
  /** Sa place : en haut à droite d'une carte, dans un en-tête. */
  style?: StyleProp<ViewStyle>;
  testID: string;
};

/**
 * Le menu « ⋮ » commun (décisions 2026-11-21-menu-trois-points, 2026-11-21-menu-flottant et
 * 2026-11-27-notification-menu-info) : un seul bouton, trois petits points verticaux sur une pastille ronde lisible sur
 * n'importe quel fond ; ouvert, ses entrées flottent dessous, alignées à droite. Toucher une entrée ferme le menu puis
 * l'exécute. Les cartes d'une liste et la page d'une notification s'en servent.
 *
 * Ouvert, ses entrées sont posées par-dessus tout l'écran, sur un fond transparent : un toucher n'importe où ailleurs
 * (la barre du haut, la barre du bas, un bouton, le contenu) le ferme sans rien déclencher, sur tous les écrans
 * (décision 2026-12-03-menu-se-ferme-partout).
 */
export function DropdownMenu({ entries, open, onOpenChange, accessibilityLabel, style, testID }: Props) {
  const theme = useTheme();
  const { width } = useWindowDimensions();
  const anchor = useRef<ComponentRef<typeof View>>(null);
  // La place du bouton à l'écran, mesurée à l'ouverture : les entrées s'ouvrent dessous, alignées à sa droite.
  const [place, setPlace] = useState<{ top: number; right: number } | null>(null);

  function toggle() {
    if (open) {
      onOpenChange(false);

      return;
    }
    anchor.current?.measureInWindow((x: number, y: number, w: number, h: number) => setPlace({ top: y + h + Spacing.two, right: Math.max(0, width - (x + w)) }));
    onOpenChange(true);
  }

  const floating = (
    <>
      {/* Toucher ailleurs ferme le menu, et rien d'autre. */}
      <Pressable style={StyleSheet.absoluteFill} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" onPress={() => onOpenChange(false)} testID={`${testID}-backdrop`} />
      <View style={[styles.list, place ?? styles.unplaced, { borderColor: theme.backgroundSelected, backgroundColor: theme.background, shadowColor: theme.text }]} testID={`${testID}-list`}>
        {entries.map((entry) => (
          <Pressable
            key={entry.key}
            testID={`${testID}-${entry.key}`}
            accessibilityRole="button"
            onPress={() => {
              onOpenChange(false);
              entry.onPress();
            }}
            style={({ pressed }) => [styles.entry, pressed && { backgroundColor: theme.backgroundSelected }]}>
            <ThemedText type="small" style={entry.danger ? styles.danger : undefined}>
              {entry.label}
            </ThemedText>
          </Pressable>
        ))}
      </View>
    </>
  );

  // Dans un panneau : une seule fenêtre iOS. Le menu et le panneau, fermés au même instant (« Voir mon signalement »),
  // laissaient une fenêtre invisible qui bloquait l'écran (contrat web 2027-01-01-signaler-un-avis).
  const stack = useSheetStack();
  const latest = useRef({ floating, onOpenChange });
  useEffect(() => {
    latest.current = { floating, onOpenChange };
  });
  useEffect(() => {
    if (stack === null || !open) {
      return;
    }
    stack.menu(latest.current.floating, () => latest.current.onOpenChange(false));

    return () => stack.menu(null);
  }, [stack, open, place]);

  return (
    <View ref={anchor} style={[styles.menu, style]} testID={testID} collapsable={false}>
      <Pressable
        testID={`${testID}-toggle`}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={accessibilityLabel}
        hitSlop={Spacing.one}
        onPress={toggle}
        style={({ pressed }) => [styles.toggle, { backgroundColor: theme.background, shadowColor: theme.text }, pressed && styles.pressed]}>
        <SymbolView name={{ ios: 'ellipsis', android: 'more_vert', web: 'more_vert' }} size={20} tintColor={theme.text} style={styles.vertical} />
      </Pressable>
      {/* Dans un panneau, ses entrées sont dans la fenêtre du panneau, posées par l'effet plus haut. */}
      {stack === null && (
        <Modal visible={open} transparent animationType="none" onRequestClose={() => onOpenChange(false)} supportedOrientations={['portrait', 'landscape']}>
          {floating}
        </Modal>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  menu: { alignItems: 'flex-end', zIndex: 2 },
  // Une pastille ronde, pour rester lisible sur n'importe quelle photo.
  toggle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 2,
    shadowOpacity: 0.15,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 1 },
  },
  // Trois points verticaux : l'icône « ellipsis » d'iOS, tournée d'un quart de tour.
  vertical: { transform: [{ rotate: '90deg' }] },
  list: {
    position: 'absolute',
    minWidth: 180,
    borderWidth: 1,
    borderRadius: 8,
    overflow: 'hidden',
    elevation: 4,
    shadowOpacity: 0.15,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
  },
  entry: { paddingHorizontal: Spacing.three, paddingVertical: Spacing.two },
  danger: { color: ERROR_COLOR },
  pressed: { opacity: 0.6 },
  // Avant la mesure (un écran qui ne la donne pas) : en haut à droite.
  unplaced: { top: 40, right: Spacing.three },
});
