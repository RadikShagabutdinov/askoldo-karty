import { and, asc, eq } from 'drizzle-orm';
import { scenes } from '@server/shared/db';
import { ApiError } from '@server/shared/http';
import { partyWrite } from './party-records';
import { reorderSceneSlots } from './memory-order';

function sameOrder(first: string[], second: string[]) {
  return first.length === second.length && first.every((id, index) => id === second[index]);
}

export function saveSceneOrder(partyId: string, run: number, previous: string[], next: string[]) {
  return partyWrite(partyId, run, async tx => {
    const rows = await tx.select({ id: scenes.id, position: scenes.position }).from(scenes)
      .where(eq(scenes.partyId, partyId)).orderBy(asc(scenes.position), asc(scenes.id));
    const current = rows.map(row => row.id);
    if (sameOrder(current, next)) return { sceneIds: next };
    if (!sameOrder(current, previous)) {
      throw new ApiError(409, 'Список или порядок сцен изменился. Обновите список сцен и попробуйте ещё раз.');
    }
    const positions = new Map(rows.map(row => [row.id, row.position]));
    for (const [index, id] of next.entries()) {
      const position = index + 1;
      if (positions.get(id) === position) continue;
      await tx.update(scenes).set({ position }).where(and(eq(scenes.partyId, partyId), eq(scenes.id, id)));
    }
    await reorderSceneSlots(tx, partyId, next);
    return { sceneIds: next };
  });
}
