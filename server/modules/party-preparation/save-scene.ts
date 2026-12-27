import { and, eq, sql } from 'drizzle-orm';
import { sceneMembers, scenes } from '@server/shared/db';
import { conflict, partyMediaWrite } from './party-records';
import { nextPosition } from './memory-order';

type SceneUpdate = {
  id: string; version: number; run: number; name: string;
  members: { characterId: string; hint: string; body: string; image?: File; removeImage: boolean }[];
};

export async function saveScene(partyId: string, { id, version, run, name, members }: SceneUpdate) {
  await partyMediaWrite(partyId, run, async (tx, files) => {
    const saved = version === 0
      ? await tx.insert(scenes).values({ id, partyId, name,
        position: sql`(select coalesce(max(${scenes.position}), 0) + 1 from ${scenes} where ${scenes.partyId} = ${partyId})` })
        .onConflictDoNothing().returning({ id: scenes.id })
      : await tx.update(scenes).set({ name, version: version + 1 })
        .where(and(eq(scenes.id, id), eq(scenes.partyId, partyId), eq(scenes.version, version))).returning({ id: scenes.id });
    if (!saved.length) conflict();
    const previous = await tx.select().from(sceneMembers).where(eq(sceneMembers.sceneId, id));
    const oldMembers = new Map(previous.map(member => [member.characterId, member]));
    const rows = [];
    for (const { image, removeImage, ...member } of members) {
      const old = oldMembers.get(member.characterId);
      const imageFile = await files.replace(old?.imageFile ?? null, image, 'image', removeImage);
      oldMembers.delete(member.characterId);
      const unchanged = old && old.hint === member.hint && old.body === member.body && old.imageFile === imageFile;
      const memberVersion = old ? old.version + (unchanged ? 0 : 1) : 1;
      const position = old?.position ?? await nextPosition(tx, member.characterId);
      rows.push({ ...member, partyId, sceneId: id, position, imageFile, version: memberVersion,
        openedAt: old?.openedAt ?? null, viewedAt: old?.viewedAt ?? null, quality: old?.quality ?? '' });
    }
    for (const removed of oldMembers.values()) await files.replace(removed.imageFile, undefined, 'image', true);
    if (version) await tx.delete(sceneMembers).where(eq(sceneMembers.sceneId, id));
    await tx.insert(sceneMembers).values(rows);
  });
  return { id };
}
