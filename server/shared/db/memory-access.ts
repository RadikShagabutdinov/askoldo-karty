import { and, asc, eq, isNotNull, or, sql } from 'drizzle-orm';
import { memories, sceneMembers, scenes } from './schema';
import type { Transaction } from './index';

const introductionMs = 10 * 60 * 1000;
const openingIntervalMs = 5 * 60 * 1000;

export function introductionLocked(startedAt: Date | null) {
  return !startedAt || Date.now() < startedAt.getTime() + introductionMs;
}

export function nextMemoryOpenAt(lastOpenedAt: Date | null, now = Date.now()) {
  if (!lastOpenedAt) return null;
  const next = lastOpenedAt.getTime() + openingIntervalMs;
  return now < next ? new Date(next) : null;
}

export async function memoryAccess(tx: Transaction, person: { id: string; startedAt: Date | null }) {
  const locked = introductionLocked(person.startedAt);
  const [base] = await tx.select({ id: memories.id }).from(memories)
    .where(and(eq(memories.characterId, person.id), eq(memories.kind, 'free')))
    .orderBy(asc(memories.name), asc(memories.id)).limit(1);
  const baseAvailable = base ? eq(memories.id, base.id) : sql<boolean>`false`;
  return {
    locked,
    baseId: base?.id,
    memoryAvailable: locked ? baseAvailable : or(baseAvailable, isNotNull(memories.playerOpenedAt))!,
    sceneAvailable: locked ? sql<boolean>`false` : and(isNotNull(scenes.openedAt), isNotNull(sceneMembers.openedAt))!
  };
}
