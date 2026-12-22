import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { ApiError } from '@server/shared/http';

export function isValidPlayerCode(code: unknown): code is string {
  return typeof code === 'string' && /^[0-9]{4}$/.test(code);
}

function encryptionKey() {
  const value = process.env.PLAYER_CODE_KEY;
  if (!value || !/^[\da-f]{64}$/i.test(value)) {
    throw new ApiError(503, 'Для работы с кодами игроков настройте PLAYER_CODE_KEY на сервере.');
  }
  return Buffer.from(value, 'hex');
}

export function sealCode(code: string, characterId: string) {
  const nonce = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', encryptionKey(), nonce);
  cipher.setAAD(Buffer.from(characterId));
  const data = Buffer.concat([cipher.update(code, 'utf8'), cipher.final()]);
  return Buffer.concat([nonce, cipher.getAuthTag(), data]).toString('base64');
}

export function revealCode(box: string, characterId: string) {
  const bytes = Buffer.from(box, 'base64');
  const cipher = createDecipheriv('aes-256-gcm', encryptionKey(), bytes.subarray(0, 12));
  cipher.setAAD(Buffer.from(characterId));
  cipher.setAuthTag(bytes.subarray(12, 28));
  return Buffer.concat([cipher.update(bytes.subarray(28)), cipher.final()]).toString('utf8');
}
