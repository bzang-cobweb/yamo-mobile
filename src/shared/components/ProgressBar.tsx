import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/shared/theme/components/themed-text';
import { useTheme } from '@/shared/theme/hooks/use-theme';

import { TONE_COLORS } from './StatusTag';

/** En dessous de cette part, le pourcentage ne tient pas dans la partie remplie : il s'écrit juste après, sur le rail. */
const LABEL_INSIDE_FROM = 0.2;

type Props = {
  /** La part remplie, de 0 à 1 (ramenée dans ces bornes). */
  value: number;
  /** Le texte écrit dans la barre (« 60 % », servi au format de la langue) ; absent : une barre fine, sans texte. */
  label?: string | null;
  /** `primary` (par défaut) : la couleur de l'app ; sinon une couleur de pastille (`success`, `warning`…). */
  tone?: string | null;
  testID?: string;
};

/**
 * Une barre de progression servie (la progression d'une annonce, « proposer une meilleure progression ») : un rail gris
 * aux bouts arrondis, rempli de `value` dans la couleur de `tone`. Avec `label`, la barre est plus haute et le
 * pourcentage s'écrit dedans, en blanc, centré dans la partie remplie (« afficher le pourcentage de progression dans la
 * barre », « pourcentage centré dans sa zone ») ; une partie trop courte le laisse juste après elle, sur le rail.
 */
export function ProgressBar({ value, label = null, tone = 'primary', testID }: Props) {
  const theme = useTheme();
  const part = Math.min(1, Math.max(0, Number.isFinite(value) ? value : 0));
  const color = !tone || tone === 'primary' ? theme.primary : (TONE_COLORS[tone] ?? theme.primary);
  const inside = part >= LABEL_INSIDE_FROM;
  const text = label ? (
    <ThemedText type="smallBold" style={{ color: inside ? '#ffffff' : theme.text }} numberOfLines={1} testID={testID === undefined ? undefined : `${testID}-label`}>
      {label}
    </ThemedText>
  ) : null;

  return (
    <View
      style={[styles.track, label ? styles.tall : styles.thin, { backgroundColor: theme.backgroundSelected }]}
      accessibilityRole="progressbar"
      accessibilityLabel={label ?? undefined}
      accessibilityValue={{ min: 0, max: 100, now: Math.round(part * 100) }}
      testID={testID}>
      <View style={[styles.fill, { width: `${part * 100}%`, backgroundColor: color }]} testID={testID === undefined ? undefined : `${testID}-fill`}>
        {inside && text}
      </View>
      {!inside && text}
    </View>
  );
}

const styles = StyleSheet.create({
  track: { flexDirection: 'row', alignItems: 'center', overflow: 'hidden', width: '100%' },
  thin: { height: 8, borderRadius: 4 },
  tall: { height: 24, borderRadius: 12, gap: 6 },
  fill: { height: '100%', borderRadius: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8 },
});
