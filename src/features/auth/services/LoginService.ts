import type { FormValues } from '@/features/form/types';
import { apiClient, type ApiClient } from '@/shared/api/ApiClient';

import type { Challenge } from '../types';

/**
 * Se connecter, s'inscrire, le mot de passe oublié : les départs du panneau de connexion (décision
 * 2026-11-30-connexion-et-inscription-separees). Une méthode par appel.
 */
export class LoginService {
  constructor(private readonly client: ApiClient = apiClient) {}

  /**
   * `POST /api/v1/auth/login` — l'identifiant et le mot de passe (formulaire `auth.login`) : bon, un code part vers
   * l'identifiant ; validé, il connecte (ou propose de récupérer un compte en attente de suppression). Refus : 422 sur
   * `password`, et aucun code.
   */
  login(values: FormValues): Promise<Challenge> {
    return this.client.post<Challenge>('/v1/auth/login', values);
  }

  /** `POST /api/v1/auth/login/code` — « Bon retour » : un code vers l'identifiant mémorisé ; validé, il connecte. */
  loginByCode(values: FormValues): Promise<Challenge> {
    return this.client.post<Challenge>('/v1/auth/login/code', values);
  }

  /** `POST /api/v1/auth/register/code` — s'inscrire : un code vers l'identifiant (formulaire `auth.register.start`). */
  registerStart(values: FormValues): Promise<Challenge> {
    return this.client.post<Challenge>('/v1/auth/register/code', values);
  }

  /** `POST /api/v1/auth/password/code` — mot de passe oublié : un code vers l'identifiant (`auth.password.forgot`). */
  forgotPassword(values: FormValues): Promise<Challenge> {
    return this.client.post<Challenge>('/v1/auth/password/code', values);
  }

  /** `POST /api/v1/auth/password/reset` — le nouveau mot de passe (`auth.password.reset`), après le code. */
  async resetPassword(challenge: string, values: FormValues): Promise<void> {
    await this.client.post<void>('/v1/auth/password/reset', { ...values, challenge });
  }
}

export const loginService = new LoginService();
