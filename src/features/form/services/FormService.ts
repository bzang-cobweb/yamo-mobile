import { apiClient, type ApiClient } from '@/shared/api/ApiClient';
import { appendFile, type FormFile } from '@/shared/api/form-file';

import type { FieldSuggestion, FormDefinition, FormResponse, FormStepSummary, FormValues } from '../types';

/** Adresse d'envoi d'un fichier acceptée (décision 2026-11-19-contrat-champ-upload-photos). */
const UPLOAD_ENDPOINT = /^\/v1\/forms\/[a-z0-9._-]+\/uploads\/[a-z0-9_]+$/;

/** Point d'API de suggestions accepté : relatif à l'API, sans paramètre ni remontée. */
const SUGGESTIONS_ENDPOINT = /^\/v1\/[a-z0-9/_-]+$/;

/** Définitions des formulaires servies par l'API. Une méthode par appel. */
export class FormService {
  constructor(private readonly client: ApiClient = apiClient) {}

  /**
   * `GET /api/v1/forms/{name}` — libellés dans la langue de la requête. `record`
   * lie le formulaire à un enregistrement (une adresse) : prérempli, et envoyé
   * pour le modifier. `params` : la valeur d'un champ qui recharge le formulaire
   * (`?content_locale=de`, décision 2026-11-19-contrat-langue-saisie-allemand).
   */
  async get(name: string, record?: string, params: Record<string, string> = {}): Promise<FormDefinition> {
    const pairs = [...(record ? [['record', record]] : []), ...Object.entries(params)];
    const query = pairs.length > 0 ? `?${pairs.map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(value)}`).join('&')}` : '';

    return (await this.client.get<FormResponse>(`/v1/forms/${encodeURIComponent(name)}${query}`)).data;
  }

  /**
   * `POST /api/v1/forms/{name}/steps/{step}` — valide les champs d'une étape (à
   * partir de 1) sans rien enregistrer ; une étape invalide lève une `ApiError` 422.
   * `record` : les étapes d'un formulaire lié à un enregistrement peuvent différer
   * (l'étape « Langue » d'une offre modifiée, décision 2026-11-19-contrat-langue-saisie-allemand).
   * Rend ce qui se lit en tête de l'étape suivante (un total, contrat web 2026-12-28-total-avant-envoi), ou `null` (204).
   */
  async validateStep(name: string, step: number, values: FormValues, record?: string): Promise<FormStepSummary | null> {
    const query = record ? `?record=${encodeURIComponent(record)}` : '';
    const response = await this.client.post<{ data: { summary: FormStepSummary } } | undefined>(`/v1/forms/${encodeURIComponent(name)}/steps/${step}${query}`, values);

    return response?.data?.summary ?? null;
  }

  /**
   * Suggestions pour la saisie `query` d'un champ (décision
   * 2026-11-19-contrat-adresse-offre-recherche) : `GET <endpoint>?q=…`. Un point
   * d'API d'une autre forme est refusé.
   */
  async suggestions(endpoint: string, query: string): Promise<FieldSuggestion[]> {
    if (!SUGGESTIONS_ENDPOINT.test(endpoint) || endpoint.includes('..')) {
      throw new Error(`Point d'API refusé : ${endpoint}`);
    }

    return (await this.client.get<{ data: FieldSuggestion[] }>(`${endpoint}?q=${encodeURIComponent(query)}`)).data;
  }

  /**
   * Envoie un fichier pour un champ `upload` (`POST <endpoint>`, multipart, pièce
   * `file`) et renvoie son identifiant, à mettre dans la valeur du champ. Un fichier
   * refusé lève une `ApiError` 422 ; une adresse d'une autre forme est refusée.
   */
  async upload(endpoint: string, file: FormFile): Promise<string> {
    if (!UPLOAD_ENDPOINT.test(endpoint)) {
      throw new Error(`Point d'API refusé : ${endpoint}`);
    }

    const form = new FormData();
    appendFile(form, 'file', file);

    return (await this.client.postForm<{ data: { id: string } }>(endpoint, form)).data.id;
  }
}

export const formService = new FormService();
