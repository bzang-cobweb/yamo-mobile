import { SymbolView } from 'expo-symbols';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Animated, Easing, Modal, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';

import { InResizingWindow } from '@/shared/components/FixedFooterLayout';
import { closeSheets, registerSheet, SheetStackContext, useSheetStack, type SheetStack } from '@/shared/components/SheetStack';
import { useI18n } from '@/shared/i18n/I18nContext';
import { ThemedText } from '@/shared/theme/components/themed-text';
import { ThemedView } from '@/shared/theme/components/themed-view';
import { useTheme } from '@/shared/theme/hooks/use-theme';
import { MaxContentWidth, Spacing } from '@/shared/theme/theme';

/**
 * La largeur d'écran à partir de laquelle le panneau devient une colonne centrée (tablette, web) ; en dessous (un
 * téléphone), il prend toute la largeur (décision 2026-11-26-sheet-bar).
 */
export const SHEET_COLUMN_FROM = 600;

type Props = {
  visible: boolean;
  /** Le titre de l'en-tête ; vide ou absent, l'en-tête ne garde que la croix (et la flèche). */
  title?: string;
  /** Une ligne grise sous le titre (la date d'expiration d'une invitation, décision web 2026-12-13-panneau-sous-titre). */
  subtitle?: string | null;
  /**
   * La flèche de retour, à gauche dans l'en-tête : revenir à l'étape précédente du contenu (l'étape du code du panneau
   * de connexion, contrat 2026-11-28-panneau-et-profil). Absente : pas de flèche.
   */
  onBack?: () => void;
  onClose: () => void;
  children: ReactNode;
  /**
   * Faux (par défaut) : le panneau prend sa taille maximale, toute la fenêtre sous la barre d'état moins une bande
   * (décision 2026-11-26-panneaux-taille-maximale), et
   * `children` remplit la place (`flex: 1`) : un contenu qui défile le fait dans un `ScrollView` en `flex: 1`, et
   * place sous lui ce qui reste en bas. Vrai : le panneau prend la taille de son contenu, jusqu'à la taille maximale.
   */
  fitContent?: boolean;
  /** Ce qui se pose par-dessus le panneau, dans la même fenêtre (le bandeau des messages). */
  overlay?: ReactNode;
  /**
   * Vrai : un toucher sur le panneau, hors de ses boutons, s'arrête à lui et ne remonte pas à ce qui l'a ouvert (le
   * panneau du cœur, posé dans une carte qui ouvre la fiche : décision 2026-11-27-listes-de-favoris). Faux par défaut.
   */
  keepTouches?: boolean;
  /** Faux : pas de croix ; le panneau se ferme en touchant à côté (décision 2026-12-01-sans-croix-servi). Vrai par défaut. */
  closable?: boolean;
  testID?: string;
};

/** Dit à la fenêtre comment fermer ce qui est posé (`key`) ; sans `close`, ce n'est plus posé. */
type SetBack = SheetStack['back'];

const NO_BACK: SetBack = () => undefined;

/**
 * Un panneau qui monte du bas (décisions 2026-11-25-filtres-en-panneau et 2026-11-26-bottom-sheet) : un fond assombri
 * qui ferme au toucher, la ligne du titre et d'une croix (« Fermer »), bordée en bas, puis `children`, sans rien
 * ajouter autour. Les filtres d'une liste, les demandes d'un jour du calendrier.
 */
export function BottomSheet(props: Props) {
  // Le retour d'Android : ce qui est posé par-dessus le panneau se ferme d'abord, puis le panneau.
  // Posés l'un sur l'autre, le dernier d'abord.
  const back = useRef(new Map<object, () => void>());
  const setBack = useCallback<SetBack>((key, close) => {
    back.current.delete(key);
    if (close) {
      back.current.set(key, close);
    }
  }, []);
  const onBack = () => ([...back.current.values()].at(-1) ?? props.onClose)();

  return (
    // Android : la fenêtre du `Modal` passe sous les barres du système, comme sur iOS ; sinon elle commence sous la barre
    // d'état (marge du haut nulle : le panneau touchait presque le haut de l'écran) et s'arrête au-dessus de la barre de
    // navigation (bande noire en bas).
    <Modal visible={props.visible} transparent animationType="slide" statusBarTranslucent navigationBarTranslucent onRequestClose={onBack}>
      {/* Les marges de la fenêtre du panneau, pas celles de l'écran qui l'ouvre : sur un écran de la pile (le calendrier),
          la fenêtre du `Modal` ne commence pas en haut de l'écran (décision 2026-11-26-bottom-sheet). */}
      <SafeAreaProvider>
        {/* Android redimensionne cette fenêtre à l'ouverture du clavier : la barre d'un formulaire ne remonte pas en plus. */}
        <InResizingWindow>
          <StackedSheet {...props} setBack={setBack} />
        </InResizingWindow>
      </SafeAreaProvider>
    </Modal>
  );
}

/**
 * Ce que le contenu d'un panneau, ou d'une couche, pose par-dessus lui (`useSheetStack`) : sa pile, et de quoi l'afficher.
 */
function useLayers(setBack: SetBack): { stack: SheetStack; layers: ReactNode } {
  const [layer, setLayer] = useState<ReactNode>(null);
  const [menu, setMenu] = useState<ReactNode>(null);
  const [keys] = useState(() => ({ layer: {}, menu: {} }));
  const stack = useMemo<SheetStack>(
    () => ({
      back: setBack,
      cover: (next, onBack) => {
        setBack(keys.layer, onBack);
        setLayer(next);
      },
      menu: (next, onBack) => {
        setBack(keys.menu, onBack);
        setMenu(next);
      },
      close: closeSheets,
    }),
    [setBack, keys],
  );
  // Retiré avec ce qu'il portait : le retour d'Android ne le vise plus.
  useEffect(
    () => () => {
      setBack(keys.layer);
      setBack(keys.menu);
    },
    [setBack, keys],
  );

  return {
    stack,
    layers: (
      <>
        {layer}
        {menu}
      </>
    ),
  };
}

/**
 * Le panneau, et la couche que son contenu pose par-dessus (`useSheetStack`, contrat web 2027-01-01-signaler-un-avis) : le
 * formulaire « Signaler » d'un avis lu dans ce panneau. Par-dessus ce que l'écran y pose
 * déjà (`overlay`), sauf le bandeau des messages, toujours devant.
 */
function StackedSheet({ overlay, setBack, ...props }: Props & { setBack: SetBack }) {
  const { stack, layers } = useLayers(setBack);
  const onClose = useRef(props.onClose);
  useEffect(() => {
    onClose.current = props.onClose;
  });
  useEffect(() => (props.visible ? registerSheet(() => onClose.current()) : undefined), [props.visible]);

  return (
    <SheetStackContext.Provider value={stack}>
      <Sheet
        {...props}
        overlay={
          <>
            {overlay}
            {layers}
          </>
        }
      />
    </SheetStackContext.Provider>
  );
}

/** La durée de la montée et de la descente d'une couche, proche de celle d'un `Modal` (`slide`). */
export const SHEET_LAYER_DURATION = 300;

/**
 * Un panneau posé par-dessus un autre, dans la même fenêtre (le formulaire d'une liste en panneau, décision
 * 2026-12-01-formulaire-par-dessus-la-liste) : le même panneau que `BottomSheet`, sans `Modal` à lui. Deux fenêtres
 * iOS imbriquées qui se ferment ensemble laissaient une fenêtre invisible qui bloquait l'app ; une couche dans la
 * fenêtre du premier se ferme avec lui. Comme un `Modal` (`slide`), il monte du bas, fond compris, et redescend quand
 * `visible` passe à faux ; ce que son contenu pose se pose sur elle ; `onHidden` dit qu'il est sorti, pour cesser de le rendre (décision
 * 2026-12-01-couche-animee).
 */
export function SheetLayer({ visible = true, onHidden, ...props }: Omit<Props, 'visible'> & { visible?: boolean; onHidden?: () => void }) {
  const { height } = useWindowDimensions();
  const progress = useRef(new Animated.Value(0)).current;
  const { stack, layers } = useLayers(useSheetStack()?.back ?? NO_BACK);

  useEffect(() => {
    const animation = Animated.timing(progress, {
      toValue: visible ? 1 : 0,
      duration: SHEET_LAYER_DURATION,
      easing: visible ? Easing.out(Easing.cubic) : Easing.in(Easing.cubic),
      useNativeDriver: true,
    });
    animation.start(({ finished }) => {
      if (finished && !visible) {
        onHidden?.();
      }
    });

    return () => animation.stop();
  }, [visible, progress, onHidden]);

  const translateY = progress.interpolate({ inputRange: [0, 1], outputRange: [height, 0] });

  return (
    <Animated.View style={[StyleSheet.absoluteFill, { transform: [{ translateY }] }]} pointerEvents={visible ? 'auto' : 'none'} testID={`${props.testID ?? 'bottom-sheet'}-layer`}>
      <SheetStackContext.Provider value={stack}>
        <Sheet
          {...props}
          visible={visible}
          overlay={
            <>
              {props.overlay}
              {layers}
            </>
          }
        />
      </SheetStackContext.Provider>
    </Animated.View>
  );
}

function Sheet({ visible, title = '', subtitle = null, onBack, onClose, children, fitContent = false, overlay = null, keepTouches = false, closable = true, testID = 'bottom-sheet' }: Props) {
  const { t } = useI18n();
  const insets = useSafeAreaInsets();
  const theme = useTheme();
  const { width } = useWindowDimensions();
  const column = width >= SHEET_COLUMN_FROM;

  return (
    <>
      {/* Le fond assombri derrière tout le panneau : ses coins arrondis du haut se voient sur lui. Le panneau occupe
          la fenêtre réelle du `Modal`, moins une bande en haut (la barre d'état et `Spacing.four`) : une hauteur fixe
          calculée sur l'écran débordait quand la fenêtre est plus petite (le calendrier, décision 2026-11-26-bottom-sheet). */}
      <View style={[styles.root, { paddingTop: insets.top + Spacing.four }]}>
        <Pressable style={StyleSheet.absoluteFill} accessibilityRole="button" accessibilityLabel={t('nav.close')} onPress={onClose} testID={`${testID}-backdrop`} />
        <ThemedView
          style={[styles.sheet, column && styles.column, fitContent ? styles.sheetFit : styles.sheetFill, { paddingBottom: insets.bottom }]}
          onStartShouldSetResponder={keepTouches ? () => true : undefined}
          testID={testID}>
          {/* Sans titre, pas de bordure sous la barre : seule la croix reste (décision web 2026-12-13-panneau-sans-titre). */}
          <View style={[styles.header, title === '' ? styles.headerBare : { borderBottomColor: theme.backgroundSelected }]} testID={`${testID}-header`}>
            {onBack && (
              <Pressable testID={`${testID}-back`} accessibilityRole="button" accessibilityLabel={t('nav.back')} hitSlop={Spacing.two} onPress={onBack}>
                <SymbolView name={{ ios: 'chevron.left', android: 'arrow_back', web: 'arrow_back' }} tintColor={theme.text} size={20} />
              </Pressable>
            )}
            {title === '' ? (
              <View style={styles.title} />
            ) : (
              <View style={styles.title}>
                <ThemedText type="smallBold" accessibilityRole="header" testID={`${testID}-heading`}>
                  {title}
                </ThemedText>
                {subtitle ? (
                  <ThemedText type="small" themeColor="textSecondary" testID={`${testID}-subtitle`}>
                    {subtitle}
                  </ThemedText>
                ) : null}
              </View>
            )}
            {closable && (
              <Pressable testID={`${testID}-close`} accessibilityRole="button" accessibilityLabel={t('nav.close')} hitSlop={Spacing.two} onPress={onClose}>
                <SymbolView name={{ ios: 'xmark', android: 'close', web: 'close' }} tintColor={theme.text} size={20} />
              </Pressable>
            )}
          </View>
          <View style={fitContent ? styles.fit : styles.fill} testID={`${testID}-content`}>
            {children}
          </View>
        </ThemedView>
      </View>
      {/* Fermé, il descend encore un instant : ce qui se pose dessus (son bandeau des messages) disparaît tout de suite,
          sinon le message de l'envoi qui le ferme s'affichait deux fois, dans le panneau et sur la page. */}
      {visible && overlay}
    </>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: 'rgba(0,0,0,0.3)' },
  sheet: { borderTopLeftRadius: 20, borderTopRightRadius: 20, overflow: 'hidden' },
  // Sur un grand écran, tout le panneau (titre, contenu, barre) en colonne centrée, de la largeur du contenu des écrans
  // (décision 2026-11-26-sheet-bar).
  column: { width: '100%', maxWidth: MaxContentWidth / 2, alignSelf: 'center' },
  // Taille maximale : toute la place sous la bande du haut.
  sheetFill: { flex: 1 },
  // Taille du contenu : posé en bas, il ne dépasse pas la place sous la bande du haut.
  sheetFit: { marginTop: 'auto', flexShrink: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
    paddingHorizontal: Spacing.four,
    paddingTop: Spacing.four,
    paddingBottom: Spacing.three,
    borderBottomWidth: 1,
  },
  headerBare: { borderBottomWidth: 0, paddingBottom: 0 },
  title: { flex: 1 },
  // Taille maximale : le contenu remplit la place.
  fill: { flex: 1 },
  // Taille du contenu : il rétrécit seulement quand il dépasse la taille maximale.
  fit: { flexShrink: 1 },
});
