import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { MonthGrid, type MonthGridCell } from '@/shared/components/MonthGrid';
import { useI18n } from '@/shared/i18n/I18nContext';
import { ThemedText } from '@/shared/theme/components/themed-text';
import { useTheme } from '@/shared/theme/hooks/use-theme';
import { Spacing } from '@/shared/theme/theme';

import { formatDate, toIsoDate, type DateFormats } from '../../utils/dates';

/** Un lundi connu, pour nommer les jours de la semaine dans la langue. */
const MONDAY = new Date(2024, 0, 1);

/** Sans borne, les années proposées : de 120 ans avant à 10 ans après l'année en cours. */
const YEARS_BEFORE = 120;
const YEARS_AFTER = 10;

/** Quatre années par ligne ; la hauteur d'une ligne, pour ouvrir la liste sur l'année montrée. */
const YEAR_COLUMNS = 4;
const YEAR_ROW_HEIGHT = 52;

type Props = {
  /** La date choisie, en noir dans la grille ; `null` : aucune. */
  value: Date | null;
  /** La date sur laquelle le calendrier s'ouvre. */
  start: Date;
  minimumDate?: Date;
  maximumDate?: Date;
  formats: DateFormats;
  onChoose: (date: Date) => void;
  testID: string;
};

/**
 * Le calendrier d'un champ date sur Android, dans le panneau du champ comme celui d'iOS : le calendrier natif
 * (Material 3, `@expo/ui`) ne s'affiche pas dans la fenêtre d'un `Modal`, et le sélecteur de la communauté n'y ouvre
 * qu'une boîte de dialogue. La grille de mois de l'app (`MonthGrid`) ; toucher le mois ouvre la liste des années (une
 * date de naissance), dans les bornes servies (`range`).
 */
export function DateCalendar({ value, start, minimumDate, maximumDate, formats, onChoose, testID }: Props) {
  const { t, locale } = useI18n();
  const theme = useTheme();
  const [month, setMonth] = useState(new Date(start.getFullYear(), start.getMonth(), 1));
  const [choosingYear, setChoosingYear] = useState(false);
  const today = new Date();
  const todayIso = toIsoDate(today);
  const valueIso = value ? toIsoDate(value) : null;
  const min = minimumDate ? toIsoDate(minimumDate) : null;
  const max = maximumDate ? toIsoDate(maximumDate) : null;
  const firstYear = minimumDate?.getFullYear() ?? today.getFullYear() - YEARS_BEFORE;
  const lastYear = maximumDate?.getFullYear() ?? today.getFullYear() + YEARS_AFTER;

  /** Le premier du mois, ramené dans les bornes. */
  function clampMonth(date: Date): Date {
    if (minimumDate && date < new Date(minimumDate.getFullYear(), minimumDate.getMonth(), 1)) {
      return new Date(minimumDate.getFullYear(), minimumDate.getMonth(), 1);
    }
    if (maximumDate && date > new Date(maximumDate.getFullYear(), maximumDate.getMonth(), 1)) {
      return new Date(maximumDate.getFullYear(), maximumDate.getMonth(), 1);
    }

    return date;
  }

  function chooseYear(year: number) {
    setMonth(clampMonth(new Date(year, month.getMonth(), 1)));
    setChoosingYear(false);
  }

  if (choosingYear) {
    const years = Array.from({ length: lastYear - firstYear + 1 }, (_, index) => firstYear + index);
    const shownRow = Math.floor((month.getFullYear() - firstYear) / YEAR_COLUMNS);

    return (
      <ScrollView style={styles.years} contentOffset={{ x: 0, y: Math.max(0, (shownRow - 2) * YEAR_ROW_HEIGHT) }} testID={`${testID}-years`}>
        <View style={styles.yearGrid}>
          {years.map((year) => {
            const shown = year === month.getFullYear();

            return (
              <View key={year} style={styles.yearCell}>
                <Pressable
                  testID={`${testID}-year-${year}`}
                  accessibilityRole="button"
                  accessibilityState={{ selected: shown }}
                  onPress={() => chooseYear(year)}
                  style={({ pressed }) => [styles.year, shown && { backgroundColor: theme.text }, pressed && styles.pressed]}>
                  <ThemedText style={shown ? { color: theme.background } : undefined}>{year}</ThemedText>
                </Pressable>
              </View>
            );
          })}
        </View>
      </ScrollView>
    );
  }

  const cells: MonthGridCell[] = [];
  for (let day = new Date(month); day.getMonth() === month.getMonth(); day = new Date(day.getFullYear(), day.getMonth(), day.getDate() + 1)) {
    const iso = toIsoDate(day);
    cells.push({ date: iso, day: day.getDate(), disabled: Boolean((min && iso < min) || (max && iso > max)), selected: iso === valueIso, today: iso === todayIso });
  }

  const monthKey = toIsoDate(month).slice(0, 7);
  const label = formatDate(month, locale, formats.month);
  const weekdays = Array.from({ length: 7 }, (_, offset) => formatDate(new Date(MONDAY.getFullYear(), MONDAY.getMonth(), MONDAY.getDate() + offset), locale, formats.weekday));

  return (
    <MonthGrid
      testID={`${testID}-grid`}
      label={label.charAt(0).toUpperCase() + label.slice(1)}
      weekdays={weekdays.map((weekday) => weekday.charAt(0).toUpperCase() + weekday.slice(1))}
      offset={(month.getDay() + 6) % 7}
      cells={cells}
      onPress={(iso) => onChoose(new Date(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, Number(iso.slice(8, 10))))}
      onPrevious={!min || monthKey > min.slice(0, 7) ? () => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1)) : null}
      onNext={!max || monthKey < max.slice(0, 7) ? () => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1)) : null}
      previousLabel={t('form.previousMonth')}
      nextLabel={t('form.nextMonth')}
      onLabelPress={() => setChoosingYear(true)}
    />
  );
}

const styles = StyleSheet.create({
  years: { maxHeight: YEAR_ROW_HEIGHT * 6 },
  yearGrid: { flexDirection: 'row', flexWrap: 'wrap' },
  yearCell: { width: `${100 / YEAR_COLUMNS}%`, height: YEAR_ROW_HEIGHT, padding: Spacing.one },
  year: { flex: 1, alignItems: 'center', justifyContent: 'center', borderRadius: 20 },
  pressed: { opacity: 0.6 },
});
