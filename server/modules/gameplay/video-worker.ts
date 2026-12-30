import { randomUUID } from 'node:crypto';
import { unlink } from 'node:fs/promises';
import { and, asc, eq, inArray } from 'drizzle-orm';
import { db, videoReplies } from '@server/shared/db';
import { ApiError } from '@server/shared/http';
import { mediaPath } from '@server/shared/media';
import { transcodeVideo } from './video-transcode';

async function discard(key: string | null) {
  if (key) await unlink(mediaPath(key)).catch(error => {
    if (error.code !== 'ENOENT') console.error('Не удалось удалить временное видео:', error.code);
  });
}

async function processNext() {
  // A single server drains the durable queue. Resume interrupted encodes
  // from their unchanged source, never from a partially written output.
  const [job] = await db.select().from(videoReplies)
    .where(inArray(videoReplies.status, ['queued', 'processing']))
    .orderBy(asc(videoReplies.sentAt)).limit(1);
  if (!job) return false;
  const [claimed] = await db.update(videoReplies).set({ status: 'processing' })
    .where(and(eq(videoReplies.id, job.id), eq(videoReplies.status, job.status))).returning();
  if (!claimed) return true;

  const active = and(eq(videoReplies.id, job.id), eq(videoReplies.status, 'processing'));
  const fileKey = randomUUID() + '.mp4';
  let durationMs: number;
  try {
    if (!job.sourceKey) throw new Error('Нет исходного файла.');
    durationMs = await transcodeVideo(job.sourceKey, fileKey);
  } catch (error) {
    await discard(fileKey);
    const missingTool = (error as NodeJS.ErrnoException).code === 'ENOENT';
    const message = error instanceof ApiError ? error.message : missingTool
      ? 'Сервер не смог запустить обработку видео. Сообщите мастеру и повторите отправку позже.'
      : 'Не удалось обработать видео. Попробуйте другой файл.';
    if (!(error instanceof ApiError)) console.error('Ошибка обработки видео:', (error as NodeJS.ErrnoException).code);
    await db.update(videoReplies).set({ status: 'failed', sourceKey: null, error: message }).where(active);
    await discard(job.sourceKey);
    return true;
  }

  // Reset may have removed this reply while FFmpeg was running.
  const [ready] = await db.update(videoReplies).set({
    status: 'ready', sourceKey: null, fileKey, durationMs, error: null
  }).where(active).returning({ id: videoReplies.id });
  if (!ready) await discard(fileKey);
  await discard(job.sourceKey);
  return true;
}

let running = false;
let stopped = false;

export function wakeVideoWorker() {
  if (running || stopped) return;
  running = true;
  void (async () => {
    try {
      while (!stopped && await processNext()) { /* one encode at a time */ }
    } catch (error) {
      console.error('Не удалось проверить очередь видео:', (error as NodeJS.ErrnoException).code);
    } finally {
      running = false;
    }
  })();
}

export async function startVideoWorker() {
  // Before accepting HTTP requests no upload from the previous process can resume.
  const abandoned = await db.delete(videoReplies).where(eq(videoReplies.status, 'uploading'))
    .returning({ key: videoReplies.sourceKey });
  for (const row of abandoned) await discard(row.key);
  stopped = false;
  wakeVideoWorker();
  const timer = setInterval(wakeVideoWorker, 5000);
  timer.unref();
  return () => {
    stopped = true;
    clearInterval(timer);
  };
}
