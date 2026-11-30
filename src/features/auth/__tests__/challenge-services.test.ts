import type { ApiClient } from '@/shared/api/ApiClient';

import { LoginService } from '../services/LoginService';
import { RegisterService } from '../services/RegisterService';
import { SessionService } from '../services/SessionService';
import { VerificationService } from '../services/VerificationService';
import type { Challenge } from '../types';

jest.mock('@/shared/config', () => ({ API_URL: 'http://api.test' }));

const challenge: Challenge = { challenge: 'abc', channel: 'email', destination: 'j•••@example.com' };

function client(response: unknown) {
  return { post: jest.fn().mockResolvedValue(response) };
}

describe('services des opérations vérifiées par code (une méthode par appel)', () => {
  // « Se connecter » : le bon mot de passe envoie un code (le défi) ; refus : 422 sur `password`, sans code. Les autres
  // départs renvoient aussi le défi (décision 2026-11-30-connexion-et-inscription-separees).
  it('LoginService.login : POST /v1/auth/login avec l’identifiant et le mot de passe, renvoie le défi', async () => {
    const fake = client(challenge);

    await expect(new LoginService(fake as unknown as ApiClient).login({ channel: 'email', email: 'ada@example.com', password: 'x' })).resolves.toBe(challenge);
    expect(fake.post).toHaveBeenCalledWith('/v1/auth/login', { channel: 'email', email: 'ada@example.com', password: 'x' });
  });

  it.each([
    ['LoginService.loginByCode', '/v1/auth/login/code', (c: ApiClient) => new LoginService(c).loginByCode({ channel: 'email', email: 'ada@example.com' })],
    ['LoginService.registerStart', '/v1/auth/register/code', (c: ApiClient) => new LoginService(c).registerStart({ channel: 'email', email: 'ada@example.com' })],
    ['LoginService.forgotPassword', '/v1/auth/password/code', (c: ApiClient) => new LoginService(c).forgotPassword({ channel: 'email', email: 'ada@example.com' })],
  ])('%s : POST %s, renvoie le défi', async (_name, path, call) => {
    const fake = client(challenge);

    await expect(call(fake as unknown as ApiClient)).resolves.toBe(challenge);
    expect(fake.post).toHaveBeenCalledWith(path, { channel: 'email', email: 'ada@example.com' });
  });

  it('LoginService.resetPassword : POST /v1/auth/password/reset avec le défi', async () => {
    const fake = client(undefined);

    await new LoginService(fake as unknown as ApiClient).resetPassword('abc', { password: 'secret', password_confirmation: 'secret' });

    expect(fake.post).toHaveBeenCalledWith('/v1/auth/password/reset', { password: 'secret', password_confirmation: 'secret', challenge: 'abc' });
  });

  it('VerificationService.verify : envoie défi, canal, code et appareil', async () => {
    const fake = client({ data: { id: 1 } });

    await new VerificationService(fake as unknown as ApiClient).verify(challenge, '123456', 'iPhone');

    expect(fake.post).toHaveBeenCalledWith('/v1/auth/codes/verify', {
      challenge: 'abc',
      channel: 'email',
      code: '123456',
      device_name: 'iPhone',
    });
  });

  it('VerificationService.verify : distingue code suivant, session et compte modifié', async () => {
    const next = { challenge: 'abc', channel: 'sms', destination: '+41 ••• 67' };
    const verify = (response: unknown) => new VerificationService(client(response) as unknown as ApiClient).verify(challenge, '1', 'x');

    await expect(verify(next)).resolves.toEqual({ kind: 'pending', challenge: next });
    await expect(verify({ data: { id: 1 }, token: 't' })).resolves.toEqual({ kind: 'session', session: { user: { id: 1 }, token: 't' } });
    await expect(verify({ data: { id: 1 } })).resolves.toEqual({ kind: 'user', user: { id: 1 } });
    await expect(verify({ next: 'password', challenge: 'abc', mode: 'create' })).resolves.toEqual({ kind: 'password', challenge: 'abc', mode: 'create' });
    // Sans mode : le code du mot de passe oublié (son nouveau mot de passe a sa page).
    await expect(verify({ next: 'password', challenge: 'abc' })).resolves.toEqual({ kind: 'password', challenge: 'abc', mode: null });
    await expect(verify({ next: 'restore', challenge: 'abc', deletion_date: '2026-12-20' })).resolves.toEqual({
      kind: 'restore',
      challenge: 'abc',
      deletionDate: '2026-12-20',
    });
  });

  it('SessionService.open : POST /v1/auth/session (défi, valeurs, appareil) → connecté ou inscription', async () => {
    const signedIn = client({ data: { id: 1 }, token: 't' });

    await expect(new SessionService(signedIn as unknown as ApiClient).open('abc', { password: 'secret' }, 'iPhone')).resolves.toEqual({
      kind: 'session',
      session: { user: { id: 1 }, token: 't' },
    });
    expect(signedIn.post).toHaveBeenCalledWith('/v1/auth/session', { challenge: 'abc', password: 'secret', device_name: 'iPhone' });

    const register = client({ next: 'register', challenge: 'abc' });
    await expect(
      new SessionService(register as unknown as ApiClient).open('abc', { password: 'secret', password_confirmation: 'secret' }, 'iPhone'),
    ).resolves.toEqual({ kind: 'register', challenge: 'abc' });
    expect(register.post).toHaveBeenCalledWith('/v1/auth/session', {
      challenge: 'abc',
      password: 'secret',
      password_confirmation: 'secret',
      device_name: 'iPhone',
    });
  });

  it('RegisterService.register : POST /v1/auth/register avec le défi et l’appareil → la session (201)', async () => {
    const fake = client({ data: { id: 2 }, token: 'u' });

    await expect(new RegisterService(fake as unknown as ApiClient).register('abc', { first_name: 'Awa', last_name: 'Diallo', phone: '' }, 'iPhone')).resolves.toEqual({
      user: { id: 2 },
      token: 'u',
    });
    expect(fake.post).toHaveBeenCalledWith('/v1/auth/register', { challenge: 'abc', first_name: 'Awa', last_name: 'Diallo', phone: '', device_name: 'iPhone' });
  });

  it('VerificationService.resend : POST /v1/auth/codes/resend', async () => {
    const fake = client(undefined);

    await new VerificationService(fake as unknown as ApiClient).resend(challenge);

    expect(fake.post).toHaveBeenCalledWith('/v1/auth/codes/resend', { challenge: 'abc' });
  });
});
