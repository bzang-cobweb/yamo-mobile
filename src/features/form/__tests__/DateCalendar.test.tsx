import { fireEvent, render, screen } from '@testing-library/react-native';

import { I18nContext } from '@/shared/i18n/I18nContext';
import { TEST_I18N } from '@/shared/i18n/test-messages';

import { DateCalendar } from '../components/fields/DateCalendar';
import { dateFormats } from '../utils/dates';

jest.mock('expo-symbols', () => ({ SymbolView: () => null }));

async function renderCalendar(props: Partial<Parameters<typeof DateCalendar>[0]> = {}) {
  const onChoose = jest.fn();
  await render(
    <I18nContext.Provider value={TEST_I18N}>
      <DateCalendar testID="cal" value={null} start={new Date(1998, 10, 19)} formats={dateFormats()} onChoose={onChoose} {...props} />
    </I18nContext.Provider>,
  );

  return onChoose;
}

describe('DateCalendar (calendrier des dates sur Android)', () => {
  it('s’ouvre sur le mois de départ, le jour choisi marqué, et renvoie le jour touché', async () => {
    const onChoose = await renderCalendar({ value: new Date(1998, 10, 19) });

    expect(screen.getByTestId('cal-grid-label')).toHaveTextContent('Novembre 1998');
    expect(screen.getByTestId('cal-grid-day-1998-11-19')).toHaveProp('accessibilityState', expect.objectContaining({ selected: true }));

    await fireEvent.press(screen.getByTestId('cal-grid-day-1998-11-12'));
    expect(onChoose).toHaveBeenCalledWith(new Date(1998, 10, 12));
  });

  it('toucher le mois ouvre les années dans les bornes ; une année choisie revient au même mois de cette année', async () => {
    await renderCalendar({ maximumDate: new Date(2005, 11, 15) });

    await fireEvent.press(screen.getByTestId('cal-grid-label'));
    expect(screen.getByTestId('cal-year-2005')).toBeTruthy();
    expect(screen.queryByTestId('cal-year-2006')).toBeNull();

    await fireEvent.press(screen.getByTestId('cal-year-1990'));
    expect(screen.getByTestId('cal-grid-label')).toHaveTextContent('Novembre 1990');
  });

  it('hors bornes : jours grisés, pas de flèche au-delà, année ramenée au dernier mois permis', async () => {
    await renderCalendar({ start: new Date(2030, 0, 10), minimumDate: new Date(2030, 0, 10), maximumDate: new Date(2031, 0, 10) });

    expect(screen.getByTestId('cal-grid-day-2030-01-09')).toBeDisabled();
    expect(screen.getByTestId('cal-grid-day-2030-01-10')).not.toBeDisabled();
    expect(screen.getByTestId('cal-grid-previous')).toBeDisabled();

    await fireEvent.press(screen.getByTestId('cal-grid-label'));
    expect(screen.queryByTestId('cal-year-2029')).toBeNull();
    await fireEvent.press(screen.getByTestId('cal-year-2031'));
    expect(screen.getByTestId('cal-grid-label')).toHaveTextContent('Janvier 2031');
    expect(screen.getByTestId('cal-grid-next')).toBeDisabled();
  });
});
