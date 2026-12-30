import { desc, eq } from 'drizzle-orm';
import { scenes, videoTasks, type Transaction } from './index';

export async function readVideoTask(tx: Transaction, partyId: string) {
  const [task] = await tx.select().from(videoTasks).where(eq(videoTasks.partyId, partyId));
  if (!task) throw new Error('Не найдены настройки дополнительного воспоминания.');
  const order = await tx.select({ id: scenes.id, openedAt: scenes.openedAt }).from(scenes)
    .where(eq(scenes.partyId, partyId))
    .orderBy(desc(scenes.position), desc(scenes.id)).limit(2);
  const scene = task.locked && task.sceneId
    ? (await tx.select({ id: scenes.id, openedAt: scenes.openedAt }).from(scenes)
      .where(eq(scenes.id, task.sceneId)))[0]
    : order[1];
  return {
    enabled: task.enabled, title: task.title, body: task.body, manual: task.manual,
    locked: task.locked, legacySceneId: task.legacySceneId, sceneId: scene?.id ?? null,
    opened: task.enabled && (task.manual || Boolean(scene?.openedAt))
  };
}
