import { asc, eq, sql } from 'drizzle-orm';
import { characters, db, memories, parties } from '@server/shared/db';
import { requireRun } from '@server/shared/http/party-run';
import { lockParty } from '@server/modules/party-preparation';

export function startParty(partyId: string, run: number) {
  return db.transaction(async tx => {
    const party = await lockParty(tx, partyId);
    requireRun(party.run, run);
    if (party.startedAt) return { startedAt: party.startedAt };
    const people = await tx.select({ number: characters.number, trait1: characters.trait1,
      trait2: characters.trait2, hasCode: sql<boolean>`${characters.codeHash} is not null` })
      .from(characters).where(eq(characters.partyId, partyId))
      .orderBy(sql`length(${characters.number})`, asc(characters.number));
    if (!people.length) return { error: 'Добавьте хотя бы одного персонажа.' };
    const incomplete = people.flatMap(person => {
      const fields = [];
      if (!person.hasCode) fields.push('секретный код');
      if (!person.trait1.trim()) fields.push('первая черта');
      if (!person.trait2.trim()) fields.push('вторая черта');
      return fields.length ? [{ number: person.number, fields }] : [];
    });
    if (incomplete.length) return { error: 'Заполните карточки перед стартом.', incomplete };
    await tx.execute(sql`
      update ${characters} set base_memory_id = first_free.id, base_fixed = true
      from (select distinct on (character_id) character_id, id from ${memories}
        where kind = 'free' order by character_id, position) as first_free
      where ${characters.id} = first_free.character_id and ${characters.partyId} = ${partyId} and not ${characters.baseFixed}
    `);
    const [started] = await tx.update(parties).set({ startedAt: sql`clock_timestamp()` })
      .where(eq(parties.id, partyId)).returning({ startedAt: parties.startedAt });
    return started;
  });
}
