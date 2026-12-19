import { router } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { useI18n } from '@/shared/i18n/I18nContext';
import { useBack, useCurrentFormStep } from '@/shared/navigation/BackStack';
import { ThemedText } from '@/shared/theme/components/themed-text';
import { useTheme } from '@/shared/theme/hooks/use-theme';
import { Spacing } from '@/shared/theme/theme';

type Props = {
  /** Titre de l'écran, affiché au centre (« Créer un compte »). */
  title: string;
  /**
   * En petit, sous le titre : le type d'un fil de notification (« Réservation », « Abonnement », décision
   * 2026-12-04-type-sous-le-titre) ; absent : le titre seul.
   */
  subtitle?: string | null;
  /** Ce qui se pose à droite (le menu « ⋮ » d'une notification, décision 2026-11-27-notification-menu-info). */
  right?: ReactNode;
  /**
   * Une page qui se ferme au lieu de revenir (la page du code, décision 2026-11-28-app-page-du-code) : pas de flèche à
   * gauche, une croix à droite qui appelle `onClose`.
   */
  onClose?: () => void;
  /**
   * La première page d'une modale (décision 2026-11-29-app-formulaire-en-modale) : une croix à droite qui ferme la
   * modale, sans flèche ; à partir de la 2e étape d'un formulaire à étapes, la flèche revient, et la croix ferme la
   * modale.
   */
  onDismiss?: () => void;
  /**
   * Une page suivante d'une modale (le code ouvert par un formulaire, décision 2026-11-29-code-retour-et-alignement) :
   * la flèche revient à la page d'avant, la croix à droite ferme toute la modale.
   */
  onCloseAll?: () => void;
  /** L'alignement du titre : au centre par défaut ; à gauche dans une modale (décision 2026-11-29-titre-de-modale-a-gauche). */
  titleAlign?: TitleAlign;
  /**
   * Faux : jamais de croix (décision 2026-12-01-sans-croix-servi) ; une page qui n'avait que la croix prend la flèche,
   * qui la ferme de la même façon. Vrai par défaut.
   */
  closable?: boolean;
};

export type TitleAlign = 'left' | 'center' | 'right';

/**
 * En-tête d'un sous-écran, fixé en haut comme le menu du bas l'est en bas : la flèche
 * de retour à gauche, le titre au centre ; le contenu défile dessous. Une croix à droite seulement
 * dans un formulaire à étapes, à partir de la 2e étape : elle ferme la page (décision
 * 2026-11-26-croix-etapes-seulement). La flèche revient
 * à l'étape précédente d'un formulaire à étapes, sinon à l'écran précédent
 * (`BackStackProvider`). Avec `onClose`, ni flèche ni `right` : la seule croix, qui ferme la page. Le placer hors du
 * `ScrollView`.
 */
export function BackHeader({ title, subtitle, right, onClose, onDismiss, onCloseAll, titleAlign = 'center', closable: crossAllowed = true }: Props) {
  const theme = useTheme();
  const { t } = useI18n();
  const back = useBack();
  // La croix : seulement dans un formulaire à étapes, à partir de la 2e ; elle ferme sa page (décision
  // 2026-11-26-croix-etapes-seulement).
  const formStep = useCurrentFormStep();
  const closable = formStep !== null && formStep >= 1;

  // Sans titre ni sous-titre, sans bordure : rien à séparer du contenu (la page d'un profil, décision web
  // 2026-12-19-profil-sans-titre), comme le panneau d'un membre.
  const untitled = !title && !subtitle;

  // La croix seule : une page qui se ferme (`onClose`), ou la première page d'une modale, hors 2e étape et suivantes.
  const closeOnly = onClose ?? (onDismiss !== undefined && !closable ? onDismiss : undefined);

  if (closeOnly !== undefined && crossAllowed) {
    return (
      <View testID="back-header" style={[styles.bar, { backgroundColor: theme.background, borderBottomColor: theme.backgroundSelected }, untitled && styles.untitled]}>
        <ThemedText type="smallBold" numberOfLines={1} style={[styles.title, aligned(titleAlign, false)]} accessibilityRole="header" testID="back-header-title">
          {title}
        </ThemedText>
        <CloseButton label={t('nav.close')} color={theme.text} onPress={closeOnly} />
      </View>
    );
  }

  return (
    <View
      testID="back-header"
      style={[styles.bar, { backgroundColor: theme.background, borderBottomColor: theme.backgroundSelected }, untitled && styles.untitled]}>
      {subtitle ? (
        // Le titre et sa ligne dessous, alignés comme le titre seul.
        <View style={[styles.title, styles.titleBox, aligned(titleAlign, true)]} testID="back-header-titles">
          <ThemedText type="smallBold" numberOfLines={1} style={{ textAlign: aligned(titleAlign, true)?.textAlign ?? 'center' }} accessibilityRole="header" testID="back-header-title">
            {title}
          </ThemedText>
          <ThemedText type="small" themeColor="textSecondary" numberOfLines={1} style={[styles.subtitle, { textAlign: aligned(titleAlign, true)?.textAlign ?? 'center' }]} testID="back-header-subtitle">
            {subtitle}
          </ThemedText>
        </View>
      ) : (
        <ThemedText type="smallBold" numberOfLines={1} style={[styles.title, aligned(titleAlign, true)]} accessibilityRole="header" testID="back-header-title">
          {title}
        </ThemedText>
      )}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('nav.back')}
        testID="back-header-link"
        onPress={closeOnly ?? back}
        hitSlop={12}
        style={styles.back}>
        <SymbolView name={{ ios: 'chevron.left', android: 'arrow_back', web: 'arrow_back' }} size={20} tintColor={theme.text} />
      </Pressable>
      {right && (!crossAllowed || (!closable && !onCloseAll)) && <View style={styles.right}>{right}</View>}
      {crossAllowed && (closable || onCloseAll) && <CloseButton label={t('nav.close')} color={theme.text} onPress={onCloseAll ?? onDismiss ?? (() => router.back())} />}
    </View>
  );
}

/**
 * Le titre aligné : au centre, entre deux marges égales (jamais sous la flèche ni sous la croix) ; à gauche, contre la
 * marge du contenu, ou après la flèche quand elle est là ; à droite, avant la croix.
 */
function aligned(align: TitleAlign, withBack: boolean) {
  if (align === 'left') {
    return { textAlign: 'left' as const, left: withBack ? SIDE : Spacing.four };
  }
  if (align === 'right') {
    return { textAlign: 'right' as const };
  }

  return null;
}

/** La croix de droite, qui ferme la page. */
function CloseButton({ label, color, onPress }: { label: string; color: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} testID="back-header-close" onPress={onPress} hitSlop={12} style={styles.close}>
      <SymbolView name={{ ios: 'xmark', android: 'close', web: 'close' }} size={18} tintColor={color} />
    </Pressable>
  );
}

/** La place de la flèche ou de la croix, de chaque côté du titre. */
const SIDE = 56;

const styles = StyleSheet.create({
  bar: {
    height: 52,
    // Au-dessus du contenu : le menu « ⋮ » ouvert déborde dessous.
    zIndex: 3,
    justifyContent: 'center',
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  untitled: { borderBottomWidth: 0 },
  // Centré sur toute la largeur, avec une marge pour ne jamais passer sous la flèche.
  title: { position: 'absolute', left: SIDE, right: SIDE, textAlign: 'center' },
  // Le titre et sa ligne en petit dessous, l'un sur l'autre, centrés en hauteur dans la barre.
  titleBox: { top: 0, bottom: 0, justifyContent: 'center' },
  // La ligne sous le titre, plus petite que lui (« sous-titre en plus petit »).
  subtitle: { fontSize: 12, lineHeight: 16 },
  back: { position: 'absolute', left: Spacing.three, padding: Spacing.one },
  close: { position: 'absolute', right: Spacing.three, padding: Spacing.one },
  right: { position: 'absolute', right: Spacing.three, top: 10, zIndex: 3 },
});
