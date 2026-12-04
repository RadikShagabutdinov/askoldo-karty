import { useState } from 'react';
import { Availability, masterPartyApi, masterRequest, type EditableEntry } from '../../../entities/game';
import { go, partyPath } from '../../../shared/navigation';
import { Area, Back, Message, SubmitForm } from '../../../shared/ui';

export function MemoryEditor({ run, entry, characterId }: {
  run: number; entry: EditableEntry; characterId: string;
}) {
  const path = partyPath + '/characters/' + characterId;
  const url = masterPartyApi + '/characters/' + characterId + '/entries/' + entry.source + '/' + entry.id;
  const [original] = useState(entry);
  return <>
    <Back path={path}>К персонажу</Back>
    <h1>{entry.name}</h1>
    <p className="subtitle"><Availability available={entry.available} /></p>
    {original.version !== entry.version && <Message role="status">
      Текст изменился. Чтобы загрузить сохранённый вариант, вернитесь к персонажу и откройте ячейку снова.
    </Message>}
    <SubmitForm pendingLabel="Сохраняем…" label="Сохранить воспоминание" save={async data => {
      await masterRequest(url, { ...Object.fromEntries(data), version: original.version, run });
      go(path);
    }}>
      <Area label="Подсказка" name="hint" defaultValue={original.hint} />
      <Area label="Личный текст" name="body" defaultValue={original.body} />
    </SubmitForm>
  </>;
}
