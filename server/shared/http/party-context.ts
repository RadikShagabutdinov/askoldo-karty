import type { MiddlewareHandler } from 'hono';
import { db, parties } from '@server/shared/db';

export type PartyContext = { Variables: { partyId: string } };

export async function activePartyId() {
  const [party] = await db.select({ id: parties.id }).from(parties);
  return party?.id;
}

export const withParty: MiddlewareHandler<PartyContext> = async (c, next) => {
  const id = await activePartyId();
  if (!id) return c.json({ error: 'Партия не найдена.' }, 404);
  c.set('partyId', id);
  await next();
};
