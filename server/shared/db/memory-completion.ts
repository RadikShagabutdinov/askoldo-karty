import { sql } from 'drizzle-orm';
import { memories, sceneMembers, scenes } from './schema';

// Keep the outer column qualified when Drizzle renders this inside a single-table SELECT.
const characterId = sql`${sql.identifier('character')}.${sql.identifier('id')}`;

// Completion requires at least one entry and a confirmed view of every available entry.
export const memoryComplete = sql<boolean>`(
  (exists (select 1 from ${memories} where ${memories.characterId} = ${characterId})
    or exists (select 1 from ${sceneMembers} where ${sceneMembers.characterId} = ${characterId}))
  and not exists (select 1 from ${memories} where ${memories.characterId} = ${characterId}
    and (${memories.viewedAt} is null or (${memories.kind} <> 'free' and ${memories.playerOpenedAt} is null)))
  and not exists (select 1 from ${sceneMembers} join ${scenes} on ${scenes.id} = ${sceneMembers.sceneId}
    where ${sceneMembers.characterId} = ${characterId}
      and (${sceneMembers.viewedAt} is null or ${sql.identifier('scene_member')}."opened_at" is null
        or ${sql.identifier('scene')}."opened_at" is null))
)`;
