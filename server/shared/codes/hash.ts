import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';

function deriveKey(code: string, salt: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(code, salt, 64, { N: 131072, r: 8, p: 1, maxmem: 256 * 1024 * 1024 }, (error, key) => {
      if (error) reject(error);
      else resolve(key);
    });
  });
}

export async function hashCode(code: string) {
  const salt = randomBytes(16);
  const key = await deriveKey(code, salt);
  return ['scrypt-v1', salt.toString('hex'), key.toString('hex')].join('$');
}

export async function verifyCode(code: string, stored: string) {
  const [version, salt, digest] = stored.split('$');
  if (version !== 'scrypt-v1' || !/^[a-f0-9]{32}$/.test(salt) || !/^[a-f0-9]{128}$/.test(digest)) return false;
  const key = await deriveKey(code, Buffer.from(salt, 'hex'));
  return timingSafeEqual(key, Buffer.from(digest, 'hex'));
}
