import { readdir, stat, unlink } from 'node:fs/promises';
import { and, eq, lte, sql } from 'drizzle-orm';
import { db, mediaFiles, videoReplies } from '@server/shared/db';
import { mediaDirectory, mediaKeyPattern, mediaPath } from './path';

const day = 24 * 60 * 60 * 1000;

function report(error: NodeJS.ErrnoException) {
  if (error.code !== 'ENOENT') console.error('Не удалось очистить файл. Повторим при следующей проверке.', error.code);
}

async function cleanupSource(key: string, cutoff: Date) {
  const path = mediaPath(key);
  if ((await stat(path)).mtime > cutoff) return;
  const [active] = await db.select({ id: videoReplies.id }).from(videoReplies).where(eq(videoReplies.sourceKey, key));
  if (!active) await unlink(path);
}

// Newly discovered files get a full grace period, even if the server was offline for days.
export async function cleanupMedia(now = new Date()) {
  const cutoff = new Date(now.getTime() - day);
  const entries = await readdir(mediaDirectory(), { withFileTypes: true }).catch(error => {
    if (error.code === 'ENOENT') return [];
    throw error;
  });
  const known = new Set((await db.select({ key: mediaFiles.key }).from(mediaFiles)).map(row => row.key));
  const unknown = [];
  for (const entry of entries) {
    const key = entry.name;
    if (!entry.isFile() || !mediaKeyPattern.test(key)) continue;
    if (key.endsWith('.part')) await cleanupSource(key, cutoff).catch(report);
    else if (!known.has(key)) unknown.push({ key, detachedAt: now });
  }
  for (let start = 0; start < unknown.length; start += 500) {
    await db.insert(mediaFiles).values(unknown.slice(start, start + 500)).onConflictDoNothing();
  }

  const expired = and(eq(mediaFiles.referencesCount, 0), lte(mediaFiles.detachedAt, cutoff));
  const candidates = await db.select({ key: mediaFiles.key }).from(mediaFiles).where(expired);
  for (const { key } of candidates) {
    await db.transaction(async tx => {
      // Link triggers serialize with this row lock. Check the actual links as well as the count.
      const [file] = await tx.select().from(mediaFiles).where(and(eq(mediaFiles.key, key), expired,
        sql`not exists (select 1 from media_link where key = ${key})`)).for('update', { skipLocked: true });
      if (!file) return;
      try {
        await unlink(mediaPath(key));
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
      }
      await tx.delete(mediaFiles).where(eq(mediaFiles.key, key));
    }).catch(report);
  }
}
