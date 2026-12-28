import { router, type Href } from 'expo-router';
import { SymbolView, type SFSymbol } from 'expo-symbols';
import { Pressable, StyleSheet, View } from 'react-native';

import { ERROR_COLOR } from '@/features/form/components/FieldShell';
import { ThemedText } from '@/shared/theme/components/themed-text';
import { useTheme } from '@/shared/theme/hooks/use-theme';
import { Spacing } from '@/shared/theme/theme';

type Props = {
  /** L'écran ouvert ; `null` : une ligne qui montre sans ouvrir, sans chevron (décision 2026-12-05-page-partenaire-membres-historique-statistiques). */
  href: Href | null;
  /** Avant d'ouvrir `href` (les filtres d'une liste, déjà choisis). */
  onBeforeOpen?: () => void;
  /** Ouvrir autrement qu'en poussant `href` (un sous-menu dans un panneau, décision 2026-12-07-statistiques-en-panneau). */
  onOpen?: () => void;
  label: string;
  /** Le symbole devant le libellé (SF Symbols sur iOS, Material ailleurs), servi par l'API ; `null` : aucun. */
  icon?: { ios: string; android: string } | null;
  /** La ligne grise sous le libellé (la valeur actuelle, masquée, ou « Non renseigné ») ; `null` : aucune. */
  description?: string | null;
  /** Toute la ligne grise, même pour un lien qui ouvre ; servi par l'API (décision web 2026-12-28-dates-entieres). */
  descriptionFull?: boolean;
  /** Une action irréversible (« Supprimer » un pack) : un simple lien rouge, centré, sans fond, sans icône ni chevron. */
  destructive?: boolean;
  testID: string;
};

/**
 * Ligne du profil qui ouvre un de ses formulaires, une liste ou un sous-menu ; son icône d'abord, sa ligne grise sous
 * le libellé s'il en a une (contrat 2026-11-28-panneau-et-profil, point 4).
 */
export function ProfileMenuLink({ href, onBeforeOpen, onOpen, label, icon = null, description = null, descriptionFull = false, destructive = false, testID }: Props) {
  const theme = useTheme();

  function open() {
    if (href === null) {
      return;
    }
    onBeforeOpen?.();
    if (onOpen) {
      onOpen();

      return;
    }
    router.push(href);
  }

  // Une action irréversible (« Supprimer » un pack) : un simple lien rouge, centré, sans fond, sans icône ni chevron
  // (décision web 2026-12-15-lien-supprimer-rouge). Sans rien à ouvrir, c'est un texte (une absence) : à gauche, comme les blocs
  // (décision web 2026-12-26-texte-rouge-a-gauche).
  if (destructive) {
    return (
      <Pressable testID={testID} accessibilityRole={href === null ? 'text' : 'button'} disabled={href === null} onPress={open} hitSlop={8} style={({ pressed }) => [styles.plain, href === null && styles.plainText, pressed && styles.pressed]}>
        <ThemedText style={{ color: ERROR_COLOR }}>{label}</ThemedText>
      </Pressable>
    );
  }

  return (
    // Pas de `Link asChild` : il ne transmet pas le style calculé de `Pressable`.
    <Pressable
      testID={testID}
      accessibilityRole={href === null ? 'text' : 'link'}
      disabled={href === null}
      onPress={open}
      style={({ pressed }) => [styles.row, { backgroundColor: theme.backgroundElement }, pressed && href !== null && styles.pressed]}>
      {icon !== null && (
        <SymbolView
          testID={`${testID}-icon`}
          name={{ ios: icon.ios as SFSymbol, android: icon.android as never, web: icon.android as never }}
          size={20}
          tintColor={theme.text}
        />
      )}
      <View style={styles.label}>
        <ThemedText>{label}</ThemedText>
        {/* Sur une ligne, coupée par « … », pour un lien qui ouvre (décision 2026-12-05-menu-deuxieme-ligne-coupee) ; une ligne
            qui montre sans ouvrir (`info` : l'historique, les statistiques) garde tout son texte, et un lien à qui le serveur le
            demande (`description_full`, décision web 2026-12-28-dates-entieres). */}
        {description !== null && description !== '' && (
          <ThemedText type="small" themeColor="textSecondary" numberOfLines={href !== null && !descriptionFull ? 1 : undefined} testID={`${testID}-description`}>
            {description}
          </ThemedText>
        )}
      </View>
      {href !== null && (
        <SymbolView
          name={{ ios: 'chevron.right', android: 'chevron_right', web: 'chevron_right' }}
          size={16}
          tintColor={theme.textSecondary}
        />
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.three,
    borderRadius: 8,
  },
  label: { flex: 1 },
  plain: { alignSelf: 'center', paddingVertical: Spacing.three },
  plainText: { alignSelf: 'flex-start' },
  pressed: { opacity: 0.7 },
});
