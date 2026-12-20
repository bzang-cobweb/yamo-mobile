import { apiClient, type ApiClient } from '@/shared/api/ApiClient';

import type { HomeData, HomeRecent, MemberProfile, OfferCalendarDayPanel, OfferCalendarMonth, OfferDetail, OfferDetailResponse } from '../types';

/** Offres servies par l'API. Une méthode par appel. */
export class OfferService {
  constructor(private readonly client: ApiClient = apiClient) {}

  /**
   * `GET /api/v1/home` — l'accueil : le bloc « À la une » (décision 2026-11-25-bloc-a-la-une), puis un carrousel par
   * ville, 10 offres au hasard (décision 2026-11-23-accueil-carrousels-par-ville). Une API plus ancienne n'a pas le bloc.
   */
  async home(): Promise<HomeData> {
    const { data } = await this.client.get<{ data: Partial<Omit<HomeData, 'featuredSeen'>> & { featured_seen?: HomeData['featuredSeen'] } }>('/v1/home');

    return { featured: data.featured ?? [], featuredSeen: data.featured_seen ?? null, carousels: data.carousels ?? [] };
  }

  /**
   * `GET /api/v1/wishlists/recent` — le bloc « Récemment consultés » de l'accueil, pour un membre connecté (décision
   * 2026-11-27-listes-de-favoris) : son titre, l'écran de la liste entière et ses dernières offres ; `null` sans offre
   * consultée.
   */
  async recent(): Promise<HomeRecent | null> {
    return (await this.client.get<{ data: HomeRecent | null }>('/v1/wishlists/recent')).data;
  }

  /**
   * `POST /api/v1/offers/{id}/click` — une carte de l'accueil ou de la recherche touchée compte un clic ; pas pour son
   * propriétaire (décision 2026-11-25-compteurs-offres).
   */
  async click(id: string, from?: 'featured' | 'boosted'): Promise<void> {
    // `from` : la zone de mise en avant de l'accueil d'où elle est ouverte (décision web 2026-12-20-statistiques-zones-mises-en-avant).
    await (from ? this.client.post(`/v1/offers/${encodeURIComponent(id)}/click`, { from }) : this.client.post(`/v1/offers/${encodeURIComponent(id)}/click`));
  }

  /** `GET /api/v1/offers/{id}` — la fiche, ouverte sans connexion. */
  async get(id: string): Promise<OfferDetail> {
    return (await this.client.get<OfferDetailResponse>(`/v1/offers/${encodeURIComponent(id)}`)).data;
  }

  /**
   * Un mois d'un calendrier à son adresse (`/v1/offers/{id}/calendar`, ou celle servie pour toutes ses offres,
   * décision 2026-12-02-calendrier-mes-offres).
   */
  async calendarAt(endpoint: string, month: string | null): Promise<OfferCalendarMonth> {
    const query = month ? `?month=${encodeURIComponent(month)}` : '';

    return (await this.client.get<{ data: OfferCalendarMonth }>(`${endpoint}${query}`)).data;
  }

  /** Le panneau d'un jour d'un calendrier, à son adresse. */
  async calendarDayAt(endpoint: string, date: string): Promise<OfferCalendarDayPanel> {
    return (await this.client.get<{ data: OfferCalendarDayPanel }>(`${endpoint}/${encodeURIComponent(date)}`)).data;
  }

  /** `GET /api/v1/offers/{id}/calendar?month=AAAA-MM` — un mois de son calendrier, pour son propriétaire (décision 2026-11-19-contrat-calendrier-offre). */
  async calendar(id: string, month: string | null): Promise<OfferCalendarMonth> {
    const query = month ? `?month=${encodeURIComponent(month)}` : '';

    return (await this.client.get<{ data: OfferCalendarMonth }>(`/v1/offers/${encodeURIComponent(id)}/calendar${query}`)).data;
  }

  /** `GET /api/v1/offers/{id}/calendar/{date}` — le panneau d'un jour. */
  async calendarDay(id: string, date: string): Promise<OfferCalendarDayPanel> {
    return (await this.client.get<{ data: OfferCalendarDayPanel }>(`/v1/offers/${encodeURIComponent(id)}/calendar/${encodeURIComponent(date)}`)).data;
  }

  /**
   * `GET /api/v1/members/{id}` — la page publique d'un membre (décision 2026-11-19-page-membre) ; `panel` : la fiche de son
   * panneau, que le serveur sert plus courte (décision web 2026-12-19-panneau-membre-sans-description) ; `booking` :
   * la réservation d'où il est ouvert, son rôle et son téléphone (décision web 2026-12-19-telephone-de-cette-reservation).
   */
  async member(id: string, panel = false, booking?: string): Promise<MemberProfile> {
    const query = [panel ? 'panel=1' : null, booking ? `booking=${encodeURIComponent(booking)}` : null].filter(Boolean).join('&');

    return (await this.client.get<{ data: MemberProfile }>(`/v1/members/${encodeURIComponent(id)}${query ? `?${query}` : ''}`)).data;
  }
}

export const offerService = new OfferService();
