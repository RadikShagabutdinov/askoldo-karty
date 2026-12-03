import { createHash, randomBytes } from 'node:crypto';

export const sessionOptions = { httpOnly: true, secure: true, sameSite: 'Strict', path: '/' } as const;
export const sessionSeconds = 12 * 60 * 60;
export const masterSessionName = '__Host-askoldo_session';
export const playerSessionName = '__Host-askoldo_player';

export function createToken() {
  return randomBytes(32).toString('hex');
}

export function tokenHash(token: string) {
  return createHash('sha256').update(token).digest('hex');
}

export function isSessionToken(token: string | undefined): token is string {
  return Boolean(token && /^[a-f0-9]{64}$/.test(token));
}
