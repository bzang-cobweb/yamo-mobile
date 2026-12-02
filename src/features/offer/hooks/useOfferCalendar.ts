import { useQuery } from '@tanstack/react-query';

import { useI18n } from '@/shared/i18n/I18nContext';

import { offerService } from '../services/OfferService';

/**
 * D'où vient un calendrier : une offre (`/v1/offers/{id}/calendar`), ou une adresse servie, celle de toutes ses offres
 * (décision 2026-12-02-calendrier-mes-offres).
 */
export type CalendarSource = { id: string } | { endpoint: string };

/** La clé de cache d'un calendrier, la même pour son mois et ses jours. */
export function calendarKey(source: CalendarSource): string {
  return 'id' in source ? source.id : source.endpoint;
}

/** Un mois d'un calendrier ; `null` : le mois courant (décision 2026-11-19-contrat-calendrier-offre). */
export function useOfferCalendar(source: CalendarSource, month: string | null) {
  const { locale } = useI18n();

  return useQuery({
    queryKey: ['offer-calendar', calendarKey(source), month, locale],
    queryFn: () => ('id' in source ? offerService.calendar(source.id, month) : offerService.calendarAt(source.endpoint, month)),
    placeholderData: (previous) => previous,
  });
}

/** Le panneau d'un jour ; rien tant qu'aucun jour n'est choisi. */
export function useOfferCalendarDay(source: CalendarSource, date: string | null) {
  const { locale } = useI18n();

  return useQuery({
    queryKey: ['offer-calendar-day', calendarKey(source), date, locale],
    queryFn: () => ('id' in source ? offerService.calendarDay(source.id, String(date)) : offerService.calendarDayAt(source.endpoint, String(date))),
    enabled: date !== null,
  });
}
