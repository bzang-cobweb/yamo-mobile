import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { BottomSheet } from '@/shared/components/BottomSheet';
import { MonthGrid, type MonthGridCell } from '@/shared/components/MonthGrid';
import { useI18n } from '@/shared/i18n/I18nContext';
import { ThemedText } from '@/shared/theme/components/themed-text';
import { Spacing } from '@/shared/theme/theme';

import type { FieldProps } from '../../types';
import { dateBound, dateFormats, formatDate, parseIsoDate, toIsoDate } from '../../utils/dates';
import { FieldShell } from '../FieldShell';
import { ClearDate } from './ClearDate';
import { useInputStyle } from './inputStyle';

/** Un lundi connu, pour nommer les jours de la semaine dans la langue. */
const MONDAY = new Date(2024, 0, 1);

/**
 * Date choisie sur une grille de mois (décision 2026-11-19-contrat-calendrier-offre),
 * ouverte dans un panneau à la taille du calendrier, titré du libellé du champ, plutôt que dépliée sous le champ, qui
 * poussait le reste du formulaire (décision 2026-11-26-calendrier-en-panneau) : les jours hors bornes (`range`) et indisponibles
 * (`calendar.unavailable`) sont grisés. Fin d'une période (`calendar.after`) : les
 * jours indisponibles sont des nuits prises ; la fin se choisit après le début et au
 * plus tard le premier jour pris qui le suit (on part le matin), la période choisie
 * est surlignée.
 */
export function CalendarDateField({ field, value, onChange, error, disabled, afterValue }: FieldProps<string>) {
  const { t, locale } = useI18n();
  const inputStyle = useInputStyle(Boolean(error), Boolean(field.readonly));
  const [open, setOpen] = useState(false);
  const date = parseIsoDate(value);
  const min = dateBound(field.range?.min);
  const max = dateBound(field.range?.max);
  const unavailable = new Set(field.calendar?.unavailable ?? []);
  const isEnd = Boolean(field.calendar?.after);
  const start = isEnd ? (afterValue ?? '') : '';
  // Fin de période : au plus tard le premier jour pris après le début.
  const limit = isEnd && start ? ([...unavailable].filter((day) => day > start).sort()[0] ?? null) : null;
  const [month, setMonth] = useState(firstMonth);

  /** Le mois montré à l'ouverture : celui de la date choisie, sinon, pour une fin, celui du lendemain du début. */
  function firstMonth(): Date {
    const begin = parseIsoDate(start);
    const next = begin && new Date(begin.getFullYear(), begin.getMonth(), begin.getDate() + 1);
    // Une fin restée avant un nouveau début ne se choisit plus : le début compte.
    const chosen = isEnd && value <= start ? null : parseIsoDate(value);
    const first = chosen ?? next ?? parseIsoDate(min ?? '') ?? new Date();

    return new Date(first.getFullYear(), first.getMonth(), 1);
  }

  /** Le début a pu être choisi depuis l'affichage du champ : le mois se recalcule à chaque ouverture. */
  function toggle() {
    if (!open) {
      setMonth(firstMonth());
    }
    setOpen(!open);
  }

  function isDisabled(day: string): boolean {
    if ((min && day < min) || (max && day > max)) {
      return true;
    }
    if (!isEnd) {
      return unavailable.has(day);
    }

    return !start || day <= start || (limit !== null && day > limit);
  }

  const cells: MonthGridCell[] = [];
  for (let day = new Date(month); day.getMonth() === month.getMonth(); day = new Date(day.getFullYear(), day.getMonth(), day.getDate() + 1)) {
    const iso = toIsoDate(day);
    cells.push({
      date: iso,
      day: day.getDate(),
      disabled: isDisabled(iso),
      selected: iso === value || (isEnd && iso === start),
      inRange: isEnd && Boolean(start) && Boolean(value) && iso > start && iso < value,
    });
  }

  const monthKey = (offset: number) => toIsoDate(new Date(month.getFullYear(), month.getMonth() + offset, 1)).slice(0, 7);
  // Les formats servis par l'API (décision 2026-11-25-dates-formatees-serveur).
  const formats = dateFormats(field.date_formats);
  const label = formatDate(month, locale, formats.month);
  const weekdays = Array.from({ length: 7 }, (_, offset) =>
    formatDate(new Date(MONDAY.getFullYear(), MONDAY.getMonth(), MONDAY.getDate() + offset), locale, formats.weekday),
  );

  function choose(day: string) {
    onChange(day);
    setOpen(false);
  }

  return (
    <FieldShell field={field} error={error}>
      <Pressable
        testID={`field-${field.name}`}
        accessibilityRole="button"
        accessibilityLabel={field.label ?? field.name}
        accessibilityValue={{ text: date ? formatDate(date, locale, formats.value) : undefined }}
        accessibilityState={{ expanded: open, disabled }}
        disabled={disabled}
        onPress={toggle}
        style={inputStyle}>
        <ThemedText themeColor={date ? 'text' : 'textSecondary'}>{date ? formatDate(date, locale, formats.value) : (field.placeholder ?? t('form.selectPlaceholder'))}</ThemedText>
      </Pressable>
      {!field.required && date && <ClearDate name={field.name} disabled={disabled} onPress={() => onChange('')} />}
      <BottomSheet visible={open} title={field.label ?? ''} onClose={() => setOpen(false)} fitContent testID={`field-${field.name}-sheet`}>
        <View style={styles.grid}>
          {isEnd && !start ? (
            <ThemedText type="small" themeColor="textSecondary" testID={`field-${field.name}-hint`}>
              {t('form.chooseStartFirst')}
            </ThemedText>
          ) : null}
          <MonthGrid
            testID={`field-${field.name}-grid`}
            label={label.charAt(0).toUpperCase() + label.slice(1)}
            weekdays={weekdays.map((weekday) => weekday.charAt(0).toUpperCase() + weekday.slice(1))}
            offset={(month.getDay() + 6) % 7}
            cells={cells}
            onPress={choose}
            onPrevious={!min || monthKey(0) > min.slice(0, 7) ? () => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1)) : null}
            onNext={!max || monthKey(0) < max.slice(0, 7) ? () => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1)) : null}
            previousLabel={t('form.previousMonth')}
            nextLabel={t('form.nextMonth')}
          />
        </View>
      </BottomSheet>
    </FieldShell>
  );
}

const styles = StyleSheet.create({
  grid: { padding: Spacing.four, gap: Spacing.two },
});
