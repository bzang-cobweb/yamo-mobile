import { StyleSheet, View } from 'react-native';

import { Stars } from '@/shared/components/Stars';
import { StatusTag } from '@/shared/components/StatusTag';
import { ThemedText } from '@/shared/theme/components/themed-text';
import { useTheme } from '@/shared/theme/hooks/use-theme';
import { Spacing } from '@/shared/theme/theme';

import type { NotificationBox } from '../types';

/**
 * Les encadrés servis sous la conversation d'une page de notification (décision 2026-12-02-avis-encadre-demande) :
 * un titre, des étoiles et la note s'il y en a une, un texte, une date. Le premier : l'avis du membre sur l'offre.
 */
export function DetailBoxes({ boxes, position = 'bottom' }: { boxes: NotificationBox[]; /** Ceux du haut ou ceux du bas. */ position?: 'top' | 'bottom' }) {
  const theme = useTheme();
  const shown = boxes.filter((box) => (box.position ?? 'bottom') === position);

  if (shown.length === 0) {
    return null;
  }

  return (
    <View style={[styles.list, position === 'top' && styles.top]} testID={position === 'top' ? 'notification-detail-boxes-top' : 'notification-detail-boxes'}>
      {shown.map((box, index) => {
        const id = `notification-detail-box-${position === 'top' ? 'top-' : ''}${index}`;
        // En ligne compacte (décision 2026-12-04-encadre-ligne-compacte) : la pastille à gauche, le titre et le texte à
        // droite, un trait dessous, sans fond ni arrondi ; collé, d'un bord à l'autre de l'écran.
        if (box.layout === 'inline') {
          return (
            <View key={`${box.title}-${index}`} style={[styles.inline, { borderBottomColor: theme.backgroundSelected }, box.attached && styles.inlineAttached]} testID={id}>
              {/* À gauche, centrée en hauteur sur l'encadré (décision 2026-12-04-encadre-ligne-compacte). */}
              {box.tag && (
                <View style={styles.inlineTag} testID={`${id}-tag-box`}>
                  <StatusTag tag={box.tag} testID={`${id}-tag`} />
                </View>
              )}
              <View style={styles.inlineTexts}>
                <ThemedText type="smallBold" style={styles.inlineText} testID={`${id}-title`}>
                  {box.title}
                </ThemedText>
                {box.text && (
                  <ThemedText type="small" themeColor="textSecondary" style={styles.inlineText} testID={`${id}-text`}>
                    {box.text}
                  </ThemedText>
                )}
              </View>
            </View>
          );
        }

        return (
        <View
          key={`${box.title}-${index}`}
          // Centré, sans bordure, sur un fond, quand le serveur le demande (décisions 2026-12-04-recapitulatif-centre-sans-bordure
          // et 2026-12-04-encadre-sur-fond). En haut, il flotte par-dessus la conversation : un fond, celui de la page à
          // défaut, pour que les bulles ne se voient pas au travers (décision 2026-12-04-encadre-flottant) ; servi sans fond
          // (`filled: false`), rien : la pastille seule flotte (décision web 2026-12-09-statut-sans-fond).
          style={[styles.box, { borderColor: theme.backgroundSelected }, box.bordered === false && (box.filled ? styles.noBorder : styles.borderless), position === 'top' && box.filled !== false && { backgroundColor: theme.background }, box.filled && { backgroundColor: theme.backgroundElement }, box.centered && styles.centered, box.attached && styles.attached, box.fit && styles.fit, box.fit && box.filled && styles.fitFilled]}
          testID={`notification-detail-box-${position === 'top' ? 'top-' : ''}${index}`}>
          {box.tag && (
            <View style={[styles.tagRow, box.centered && styles.tagCentered]}>
              <StatusTag tag={box.tag} testID={`notification-detail-box-${position === 'top' ? 'top-' : ''}${index}-tag`} />
            </View>
          )}
          {/* Sans titre (le statut seul, décision 2026-12-04-encadre-statut-seul) : pas de ligne vide. */}
          {box.title !== '' && (
            <ThemedText type="smallBold" style={box.centered && styles.textCentered} testID={`notification-detail-box-${position === 'top' ? 'top-' : ''}${index}-title`}>
              {box.title}
            </ThemedText>
          )}
          {box.rating !== null && box.rating !== undefined && (
            <View style={styles.rating}>
              <Stars value={box.rating} emptyColor={theme.backgroundSelected} testID={`notification-detail-box-${position === 'top' ? 'top-' : ''}${index}-stars`} />
              {box.rating_text && <ThemedText type="small">{box.rating_text}</ThemedText>}
            </View>
          )}
          {box.text && (
            <ThemedText type="small" style={box.centered && styles.textCentered} testID={`notification-detail-box-${position === 'top' ? 'top-' : ''}${index}-text`}>
              {box.text}
            </ThemedText>
          )}
          {box.stamp && (
            <ThemedText type="small" themeColor="textSecondary" style={styles.stamp}>
              {box.stamp}
            </ThemedText>
          )}
        </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: Spacing.two, marginTop: Spacing.three },
  top: { marginTop: 0 },
  tagRow: { flexDirection: 'row' },
  box: { borderWidth: 1, borderRadius: 12, padding: Spacing.three, gap: Spacing.one },
  // Sans bordure, pas de marge intérieure en haut : moins d'espace sous la barre du haut (décision
  // 2026-12-04-recapitulatif-centre-sans-bordure).
  borderless: { borderWidth: 0, paddingTop: 0 },
  // Sur un fond (décision 2026-12-04-encadre-sur-fond), sans bordure : la marge intérieure reste, le fond la montre.
  noBorder: { borderWidth: 0 },
  // D'un bord à l'autre de l'écran, par-dessus les marges de la page, coins droits : un bandeau sous la barre du haut
  // (décision 2026-12-04-encadre-colle-a-la-barre).
  // Une petite marge égale au-dessus et au-dessous, avec ou sans fond (décision 2026-12-04-encadre-statut-seul).
  attached: { marginHorizontal: -Spacing.four, borderRadius: 0, paddingTop: Spacing.two, paddingBottom: Spacing.two },
  centered: { alignItems: 'center' },
  // À la taille de son contenu, centré, sans marge intérieure (décision 2026-12-04-encadre-statut-seul).
  fit: { alignSelf: 'center', padding: 0, paddingTop: 0, paddingBottom: 0, marginHorizontal: 0 },
  // Sur un fond, une petite marge en haut et en bas seulement, rien sur les côtés (décision 2026-12-04-encadre-statut-seul).
  fitFilled: { paddingHorizontal: 0, paddingTop: Spacing.one, paddingBottom: Spacing.one, borderRadius: 12 },
  inline: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    paddingVertical: Spacing.two,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  // Collé, d'un bord à l'autre : par-dessus les marges de la page, les mêmes marges à l'intérieur.
  inlineAttached: { marginHorizontal: -Spacing.four, paddingHorizontal: Spacing.four },
  inlineTexts: { flex: 1, gap: Spacing.half },
  inlineText: { textAlign: 'right' },
  inlineTag: { alignSelf: 'center', justifyContent: 'center' },
  tagCentered: { justifyContent: 'center' },
  textCentered: { textAlign: 'center' },
  rating: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  stamp: { textAlign: 'right' },
});
