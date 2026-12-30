import { randomUUID } from 'node:crypto';
import { unlink } from 'node:fs/promises';
import { and, eq, sql } from 'drizzle-orm';
import { playerCharacterQuery } from '@server/modules/auth';
import { lockParty, missing, partyWrite } from '@server/modules/party-preparation';
import { db, videoTasks as tasks, videoReplies as replies, type Transaction } from '@server/shared/db';
import { ApiError, field, invalid } from '@server/shared/http';
import { readRun, requireRun } from '@server/shared/http/party-run';
import { mediaPath } from '@server/shared/media';
import { readVideoTask } from '@server/shared/db/video-task';
import { saveVideoUpload, videoResponse, wakeVideoWorker } from './video-files';

export function saveVideoTask(partyId: string, input: Record<string, unknown>) {
  const { enabled } = input;
  if (typeof enabled !== 'boolean') invalid('Проверьте состояние задания.');
  const title = field(input.title, 'Заголовок', enabled, 160).trim();
  const body = field(input.body, 'Текст', enabled, 4000).trim();
  return partyWrite(partyId, readRun(input.run), async tx => {
    const task = await readVideoTask(tx, partyId);
    const locked = task.locked || (enabled && task.opened && !task.manual);
    await tx.update(tasks).set({ enabled, title, body, locked, manual: enabled && task.manual,
      sceneId: locked ? task.sceneId : null }).where(eq(tasks.partyId, partyId));
    if (!enabled) await cancelUploads(tx, partyId);
  });
}

export function openVideoTask(partyId: string, run: number) {
  return partyWrite(partyId, run, async (tx, party) => {
    if (!party.startedAt) throw new ApiError(409, 'Партия ещё не началась.');
    const task = await readVideoTask(tx, partyId);
    if (task.opened) return;
    if (!task.title || !task.body) invalid('Заполните заголовок и текст воспоминания.');
    await tx.update(tasks).set({ enabled: true, manual: true }).where(eq(tasks.partyId, partyId));
  });
}

function cancelUploads(tx: Transaction, partyId: string) {
  return tx.delete(replies).where(and(eq(replies.partyId, partyId), eq(replies.status, 'uploading')));
}

export async function onVideoSceneChange(tx: Transaction, partyId: string, sceneId: string, open: boolean) {
  const task = await readVideoTask(tx, partyId);
  if (!task.enabled || task.manual || task.sceneId !== sceneId) return;
  if (open) await tx.update(tasks).set({ locked: true, sceneId }).where(eq(tasks.partyId, partyId));
  else await cancelUploads(tx, partyId);
}

function owner(partyId: string, run: number, characterId: string) {
  return and(eq(replies.partyId, partyId), eq(replies.run, run), eq(replies.characterId, characterId));
}

export async function playerVideoTask(tx: Transaction, partyId: string, run: number, characterId: string) {
  const { opened, title, body, legacySceneId } = await readVideoTask(tx, partyId);
  if (!opened) return null;
  const [reply] = await tx.select({ status: replies.status, error: replies.error }).from(replies)
    .where(owner(partyId, run, characterId));
  const status = !reply ? 'empty' : reply.status === 'ready' || reply.status === 'failed' ? reply.status : 'processing';
  return { title, body, legacySceneId, status, error: reply?.error ?? null };
}

async function player(tx: Transaction, partyId: string, token: string | undefined, run: number) {
  const [person] = token ? await playerCharacterQuery(tx, token, partyId) : [];
  if (!person) throw new ApiError(401, 'Войдите в партию.');
  requireRun(person.run, run);
  if (!person.startedAt || !(await readVideoTask(tx, partyId)).opened) missing();
  return person.id;
}

export async function uploadVideo(partyId: string, token: string | undefined, run: number, request: Request) {
  const id = randomUUID();
  const sourceKey = id + '.part';
  // Reserve the slot without holding a database connection during the upload.
  const characterId = await db.transaction(async tx => {
    await lockParty(tx, partyId, 'share');
    const characterId = await player(tx, partyId, token, run);
    const [reserved] = await tx.insert(replies).values({ id, partyId, run, characterId, sourceKey, status: 'uploading' })
      .onConflictDoUpdate({ target: [replies.characterId, replies.run],
        set: { id, sourceKey, status: 'uploading', error: null }, setWhere: eq(replies.status, 'failed') })
      .returning({ id: replies.id });
    if (!reserved) throw new ApiError(409, 'Видео уже отправлено или загружается.');
    return characterId;
  });
  const reservation = and(eq(replies.id, id), eq(replies.status, 'uploading'));
  try {
    await saveVideoUpload(request, sourceKey);
    await db.transaction(async tx => {
      await lockParty(tx, partyId, 'share');
      if (await player(tx, partyId, token, run) !== characterId) missing();
      const [saved] = await tx.update(replies).set({ status: 'queued', sentAt: sql`clock_timestamp()` })
        .where(reservation).returning({ id: replies.id });
      if (!saved) throw new ApiError(409, 'Приём видео был остановлен.');
    });
  } catch (error) {
    // A lost COMMIT acknowledgement must not remove a queued source.
    await db.delete(replies).where(reservation);
    const [live] = await db.select({ id: replies.id }).from(replies).where(eq(replies.id, id));
    if (!live) await unlink(mediaPath(sourceKey)).catch(() => {});
    throw error;
  }
  wakeVideoWorker();
}

export async function readVideo(partyId: string, run: number, viewer: { characterId: string } | { token?: string }, range?: string) {
  const key = await db.transaction(async tx => {
    const party = await lockParty(tx, partyId, 'share');
    const id = 'characterId' in viewer ? viewer.characterId : await player(tx, partyId, viewer.token, run);
    requireRun(party.run, run);
    const [reply] = await tx.select({ key: replies.fileKey }).from(replies)
      .where(and(owner(partyId, run, id), eq(replies.status, 'ready')));
    return reply?.key ?? missing();
  });
  return videoResponse(key, range);
}

export function markVideoViewed(partyId: string, run: number, characterId: string) {
  return partyWrite(partyId, run, async tx => {
    const [reply] = await tx.update(replies).set({ viewedAt: sql`coalesce(${replies.viewedAt}, clock_timestamp())` })
      .where(and(owner(partyId, run, characterId), eq(replies.status, 'ready'))).returning({ id: replies.id });
    if (!reply) missing();
  });
}
