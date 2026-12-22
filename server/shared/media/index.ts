import { randomUUID } from 'node:crypto';
import { mkdir, readFile, unlink, writeFile } from 'node:fs/promises';
import { extname, join, resolve, sep } from 'node:path';
import { ApiError, invalid } from '@server/shared/http';

const mimeTypes: Record<string, string> = {
  png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp',
  wav: 'audio/wav', mp3: 'audio/mpeg', m4a: 'audio/mp4', aac: 'audio/aac'
};

function fileType(bytes: Buffer, kind: 'image' | 'audio') {
  const tag = (offset: number, length: number) => bytes.toString('latin1', offset, offset + length);
  if (kind === 'image') {
    if (bytes.subarray(0, 8).toString('hex') === '89504e470d0a1a0a' && tag(12, 4) === 'IHDR') return 'png';
    if (bytes.subarray(0, 3).toString('hex') === 'ffd8ff') return 'jpg';
    if (tag(0, 4) === 'RIFF' && tag(8, 4) === 'WEBP') return 'webp';
  } else {
    if (tag(0, 4) === 'RIFF' && tag(8, 4) === 'WAVE') return 'wav';
    if (tag(4, 4) === 'ftyp' && ['M4A ', 'M4B ', 'mp42', 'isom'].includes(tag(8, 4))) return 'm4a';
    if (bytes[0] === 0xff && (bytes[1] & 0xf6) === 0xf0) return 'aac';
    if (tag(0, 3) === 'ID3' || (bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0 && (bytes[1] & 6) !== 0)) return 'mp3';
  }
  invalid(kind === 'image' ? 'Выберите изображение JPEG, PNG или WebP.' : 'Выберите трек MP3, M4A, AAC или WAV.');
}

function mediaDirectory() {
  const directory = resolve(process.env.MEDIA_DIR || 'private-media');
  const client = resolve('dist');
  if (directory === client || directory.startsWith(client + sep)) throw new Error('Выберите каталог медиа за пределами dist.');
  return directory;
}

export function mediaPath(key: string) {
  if (!/^[0-9a-f-]{36}\.(png|jpg|webp|wav|mp3|m4a|aac)$/.test(key)) throw new Error('Некорректная запись файла.');
  return join(mediaDirectory(), key);
}

export async function imageResponse(key: string) {
  const bytes = await readFile(mediaPath(key));
  return new Response(new Uint8Array(bytes), { headers: {
    'Content-Type': mimeTypes[extname(key).slice(1)], 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff'
  } });
}

// Files receive immutable names. Discard new files on rollback and superseded files only after commit.
export class FileChanges {
  private created: string[] = [];
  private replaced = new Set<string>();

  async replace(previous: string | null, file: File | undefined, kind: 'image' | 'audio', remove = false) {
    if (!file && !remove) return previous;
    if (previous) this.replaced.add(previous);
    if (!file) return null;
    const limit = kind === 'image' ? 8 : 40;
    if (!file.size || file.size > limit * 1024 * 1024) throw new ApiError(400, 'Выберите непустой файл до ' + limit + ' МиБ.');
    const bytes = Buffer.from(await file.arrayBuffer());
    const key = randomUUID() + '.' + fileType(bytes, kind);
    await mkdir(mediaDirectory(), { recursive: true, mode: 0o700 });
    this.created.push(key);
    await writeFile(mediaPath(key), bytes, { mode: 0o600, flag: 'wx' });
    return key;
  }

  async finish(committed: boolean) {
    for (const key of committed ? this.replaced : this.created) {
      await unlink(mediaPath(key)).catch(error => {
        if (error.code !== 'ENOENT') console.error('Не удалось удалить неиспользуемый файл:', error.code);
      });
    }
  }
}
