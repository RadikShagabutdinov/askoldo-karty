import { eq } from 'drizzle-orm';
import { playerCharacterQuery } from '@server/modules/auth';
import { conflict, missing, partyWrite } from '@server/modules/party-preparation';
import { characters } from '@server/shared/db';
import { memoryAccess } from '@server/shared/db/memory-access';
import { ApiError, invalid } from '@server/shared/http';

type Associations = {
  associationUrl1: string | null;
  associationUrl2: string | null;
  associationVersion: number;
  characterVersion: number;
};

export function musicAssociations(person: Associations & { trait1: string; trait2: string }) {
  const { trait1, trait2, associationUrl1, associationUrl2, associationVersion, characterVersion } = person;
  return { trait1, trait2, associationUrl1, associationUrl2, associationVersion, characterVersion };
}

export function saveMusicAssociations(partyId: string, token: string, memoryId: string, update: Associations & { run: number }) {
  return partyWrite(partyId, update.run, async tx => {
    const [person] = await playerCharacterQuery(tx, token, partyId);
    if (!person) throw new ApiError(401, 'Войдите в партию.');
    const { baseId } = await memoryAccess(tx, person);
    if (baseId !== memoryId) missing();
    if (person.characterVersion !== update.characterVersion) conflict();

    const { associationUrl1, associationUrl2 } = update;
    if (associationUrl1 === person.associationUrl1 && associationUrl2 === person.associationUrl2) {
      return musicAssociations(person);
    }
    if (person.associationVersion !== update.associationVersion) conflict();
    if ((!person.trait1.trim() && associationUrl1 !== person.associationUrl1) ||
        (!person.trait2.trim() && associationUrl2 !== person.associationUrl2)) {
      invalid('Сначала мастер должен указать черту характера.');
    }
    const saved = { associationUrl1, associationUrl2, associationVersion: person.associationVersion + 1 };
    await tx.update(characters).set(saved).where(eq(characters.id, person.id));
    return musicAssociations({ ...person, ...saved });
  });
}
