import { and, eq } from 'drizzle-orm';
import { sceneMembers, scenes } from '../../shared/db';
import { conflict, draftWrite } from './party-records';

type SceneUpdate = {
  id: string; version: number; name: string;
  members: { characterId: string; hint: string; body: string }[];
};

export async function saveScene(partyId: string, { id, version, name, members }: SceneUpdate) {
  await draftWrite(partyId, async tx => {
    const saved = version === 0
      ? await tx.insert(scenes).values({ id, partyId, name }).onConflictDoNothing().returning({ id: scenes.id })
      : await tx.update(scenes).set({ name, version: version + 1 })
        .where(and(eq(scenes.id, id), eq(scenes.partyId, partyId), eq(scenes.version, version))).returning({ id: scenes.id });
    if (!saved.length) conflict();
    if (version) await tx.delete(sceneMembers).where(eq(sceneMembers.sceneId, id));
    await tx.insert(sceneMembers).values(members.map(member => ({ ...member, partyId, sceneId: id })));
  });
  return { id };
}
