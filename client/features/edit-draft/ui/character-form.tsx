import { useState } from 'react';
import { masterPartyApi, masterRequest, PlayerCodeField, type Character } from '../../../entities/game';
import { go, partyPath } from '../../../shared/navigation';
import { Field, Back, SubmitForm } from '../../../shared/ui';

export function CharacterForm({ person, refresh }: { person?: Character; refresh: () => Promise<void> }) {
  const [id] = useState(() => person?.id ?? crypto.randomUUID());
  const path = partyPath + '/characters';
  return <>
    <Back path={person ? path + '/' + id : path}>{person ? 'К персонажу' : 'К игрокам'}</Back>
    <h1>{person ? 'Карточка персонажа' : 'Новый персонаж'}</h1>
    <SubmitForm pendingLabel="Сохраняем…" label="Сохранить персонажа" save={async data => {
      await masterRequest(masterPartyApi + '/characters', { ...Object.fromEntries(data), id, version: person?.version ?? 0 });
      await refresh();
      go(path + '/' + id);
    }}>
      <Field label="Номер персонажа" name="number" defaultValue={person?.number} required pattern="[0-9]+" inputMode="numeric" maxLength={32} />
      <Field label="Первая черта" name="trait1" defaultValue={person?.trait1} maxLength={256} />
      <Field label="Вторая черта" name="trait2" defaultValue={person?.trait2} maxLength={256} />
      <PlayerCodeField label={person?.hasCode ? 'Новый секретный код (4 цифры)' : 'Секретный код (4 цифры)'} autoComplete="new-password" />
      {person?.hasCode && <small>Оставьте поле пустым, чтобы сохранить прежний код.</small>}
    </SubmitForm>
  </>;
}
