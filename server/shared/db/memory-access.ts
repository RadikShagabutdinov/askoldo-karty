import { and, asc, eq, isNotNull, or, sql } from 'drizzle-orm';
import { memories, scenes } from './schema';
import type { Transaction } from './index';

const introductionMs = 10 * 60 * 1000;

export function introductionLocked(startedAt: Date | null) {
  return !startedAt || Date.now() < startedAt.getTime() + introductionMs;
}

export const introductionMessage = 'Остальные воспоминания можно будет открывать через 10 минут после начала партии.';

export async function memoryAccess(tx: Transaction, person: { id: string; startedAt: Date | null }) {
  const locked = introductionLocked(person.startedAt);
  const [base] = locked ? await tx.select({ id: memories.id }).from(memories)
    .where(and(eq(memories.characterId, person.id), eq(memories.kind, 'free')))
    .orderBy(asc(memories.name), asc(memories.id)).limit(1) : [];
  return {
    locked,
    baseId: base?.id,
    memoryAvailable: locked ? base ? eq(memories.id, base.id) : sql<boolean>`false`
      : or(eq(memories.kind, 'free'), isNotNull(memories.openedAt))!,
    sceneAvailable: locked ? sql<boolean>`false` : isNotNull(scenes.openedAt)
  };
}
