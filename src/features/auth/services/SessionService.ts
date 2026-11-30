import type { FormValues } from '@/features/form/types';
import { apiClient, type ApiClient } from '@/shared/api/ApiClient';

import type { SessionResponse, SessionResult } from '../types';

/** Le mot de passe choisi après le code de l'inscription. Une méthode par appel. */
export class SessionService {
  constructor(private readonly client: ApiClient = apiClient) {}

  /**
   * `POST /api/v1/auth/session` — le défi vérifié de l'inscription et le mot de passe choisi, avec sa confirmation (`auth.session.new-password`) :
   * les valeurs partent telles quelles.
   * Réponse : connecté, ou (pas de compte) l'inscription à remplir avec le même défi.
   */
  async open(challenge: string, values: FormValues, deviceName: string): Promise<SessionResult> {
    const response = await this.client.post<SessionResponse>('/v1/auth/session', {
      ...values,
      challenge,
      device_name: deviceName,
    });

    if ('next' in response) {
      return { kind: 'register', challenge: response.challenge };
    }

    return { kind: 'session', session: { user: response.data, token: response.token } };
  }
}

export const sessionService = new SessionService();
