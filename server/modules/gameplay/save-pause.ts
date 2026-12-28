import { eq } from 'drizzle-orm';
import { partyWrite } from '@server/modules/party-preparation';
import { parties } from '@server/shared/db';
import { invalid } from '@server/shared/http';

export function savePause(partyId: string, run: number, pauseMinutes: unknown) {
  if (typeof pauseMinutes !== 'number' || !Number.isInteger(pauseMinutes) || pauseMinutes < 0 || pauseMinutes > 60) {
    invalid('Укажите целое число минут от 0 до 60.');
  }
  return partyWrite(partyId, run, async tx => {
    await tx.update(parties).set({ pauseMinutes }).where(eq(parties.id, partyId));
    return { pauseMinutes };
  });
}
