import { join, resolve, sep } from 'node:path';

export const mediaKeyPattern = /^[0-9a-f-]{36}\.(png|jpg|webp|wav|mp3|m4a|aac|mp4|part)$/;

export function mediaDirectory() {
  const directory = resolve(process.env.MEDIA_DIR || 'private-media');
  const client = resolve('dist');
  if (directory === client || directory.startsWith(client + sep)) throw new Error('Выберите каталог медиа за пределами dist.');
  return directory;
}

export function mediaPath(key: string) {
  if (!mediaKeyPattern.test(key)) throw new Error('Некорректная запись файла.');
  return join(mediaDirectory(), key);
}
