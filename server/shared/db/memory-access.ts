import { and, eq, isNotNull, or, sql } from 'drizzle-orm';
import { characters, memories, sceneMembers, scenes } from './schema';
import type { Transaction } from './index';

const introductionMs = 10 * 60 * 1000;
const openingIntervalMs = 5 * 60 * 1000;

export function introductionLocked(startedAt: Date | null) {
  return !startedAt || Date.now() < startedAt.getTime() + introductionMs;
}

export const openingTimes = {
  lastMemoryOpenedAt: characters.lastMemoryOpenedAt,
  pauseEndsAt: characters.pauseEndsAt
};

export function nextMemoryOpenAt(person: Pick<typeof characters.$inferSelect, keyof typeof openingTimes>, now: number) {
  if (!person.lastMemoryOpenedAt) return null;
  const next = person.pauseEndsAt ?? new Date(person.lastMemoryOpenedAt.getTime() + openingIntervalMs);
  return now < next.getTime() ? next : null;
}

type Base = Pick<typeof characters.$inferSelect, 'baseMemoryId' | 'baseFixed'>;
type Memory = Pick<typeof memories.$inferSelect, 'id' | 'kind' | 'position' | 'openedAt' | 'playerOpenedAt'>;
type Member = Pick<typeof sceneMembers.$inferSelect, 'sceneId' | 'position' | 'openedAt'>;

export function memoryOrder(person: Base, entries: Memory[], members: Member[], openScenes: Set<string>, locked: boolean) {
  const ordered = [...entries].sort((a, b) => a.position - b.position);
  const firstFree = ordered.find(entry => entry.kind === 'free');
  const baseId = person.baseFixed ? person.baseMemoryId : firstFree?.id;
  const ready = new Set<string>();
  const queued = new Set<string>();
  if (locked) return { baseId, nextBaseId: firstFree?.id, ready, queued };

  const unopened = ordered.filter(entry => entry.id !== baseId && !entry.playerOpenedAt);
  const queue = unopened.filter(entry => entry.kind !== 'music');
  for (const entry of queue.slice(0, 3)) ready.add('memory/' + entry.id);
  for (const entry of queue.slice(3)) queued.add('memory/' + entry.id);
  for (const entry of unopened) {
    if (entry.kind === 'music' && entry.openedAt) ready.add('memory/' + entry.id);
  }
  for (const member of members) {
    if (!member.openedAt && openScenes.has(member.sceneId)) ready.add('scene/' + member.sceneId);
  }
  return { baseId, nextBaseId: firstFree?.id, ready, queued };
}

export async function memoryAccess(tx: Transaction, person: { id: string; startedAt: Date | null }) {
  const locked = introductionLocked(person.startedAt);
  // Read the choice after the player lock, since another tab may have just viewed the base.
  const [base] = await tx.select({ baseMemoryId: characters.baseMemoryId, baseFixed: characters.baseFixed })
    .from(characters).where(eq(characters.id, person.id));
  const entries = await tx.select({ id: memories.id, kind: memories.kind, position: memories.position,
    openedAt: memories.openedAt, playerOpenedAt: memories.playerOpenedAt })
    .from(memories).where(eq(memories.characterId, person.id));
  const members = await tx.select({ sceneId: sceneMembers.sceneId, position: sceneMembers.position,
    openedAt: sceneMembers.openedAt, allowed: scenes.openedAt })
    .from(sceneMembers).innerJoin(scenes, eq(scenes.id, sceneMembers.sceneId))
    .where(eq(sceneMembers.characterId, person.id));
  const openScenes = new Set(members.filter(member => member.allowed).map(member => member.sceneId));
  const order = memoryOrder(base, entries, members, openScenes, locked);
  const baseAvailable = order.baseId ? eq(memories.id, order.baseId) : sql<boolean>`false`;
  return {
    ...order, locked,
    memoryAvailable: locked ? baseAvailable : or(baseAvailable, isNotNull(memories.playerOpenedAt))!,
    sceneAvailable: locked ? sql<boolean>`false` : and(isNotNull(scenes.openedAt), isNotNull(sceneMembers.openedAt))!
  };
}
