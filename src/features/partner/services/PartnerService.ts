import { apiClient, type ApiClient } from '@/shared/api/ApiClient';

import type { SeenTarget } from '@/shared/seen/SeenTracker';

import type { HomePartners, Partner, PartnerBecome } from '../types';

/** Les partenaires de l'accueil, servis sans compte (décision 2026-11-23-module-partenaires). */
export class PartnerService {
  constructor(private readonly client: ApiClient = apiClient) {}

  /**
   * `GET /api/v1/partners` — les partenaires visibles du pays, dans leur ordre. Avec l'action « Devenir partenaire »
   * (décision 2026-11-25-accueil-carte-devenir-partenaire) et où signaler les logos vus (décision web 2026-12-20-vues-reelles).
   */
  async list(): Promise<HomePartners> {
    const response = await this.client.get<{ data: Partner[]; meta?: { become?: PartnerBecome | null; seen?: SeenTarget | null } }>('/v1/partners');

    return { partners: response.data, become: response.meta?.become ?? null, seen: response.meta?.seen ?? null };
  }

  /** `GET /api/v1/partners/{id}` — un partenaire visible (décision 2026-11-23-partenaires-liste-detail). */
  async get(id: string): Promise<Partner> {
    return (await this.client.get<{ data: Partner }>(`/v1/partners/${encodeURIComponent(id)}`)).data;
  }

  /**
   * `POST /api/v1/partners/{id}/click` — un toucher sur un partenaire compte un clic ; `from: 'home'`, depuis le carrousel
   * de l'accueil (décision web 2026-12-20-statistiques-carrousel-partenaires).
   */
  async click(id: string, from?: 'home'): Promise<void> {
    await (from ? this.client.post(`/v1/partners/${encodeURIComponent(id)}/click`, { from }) : this.client.post(`/v1/partners/${encodeURIComponent(id)}/click`));
  }
}

export const partnerService = new PartnerService();
