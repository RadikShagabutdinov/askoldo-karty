import { useState } from 'react';
import { masterParties, masterRequest, type Draft, type Character } from '../../../entities/game';
import { go, partyPath } from '../../../shared/navigation';
import { Field, Back, SubmitForm } from '../../../shared/ui';

export function CharacterForm({ draft, person }: { draft: Draft; person?: Character }) {
  const [id] = useState(() => person?.id ?? crypto.randomUUID());
  const base = partyPath(draft.id);
  return <>
    <Back path={person ? base + '/characters/' + id : base}>{person ? 'К персонажу' : 'К партии'}</Back>
    <h1>{person ? 'Карточка персонажа' : 'Новый персонаж'}</h1>
    <SubmitForm pendingLabel="Сохраняем…" label="Сохранить персонажа" save={async data => {
      await masterRequest(masterParties + '/' + draft.id + '/characters', { ...Object.fromEntries(data), id, version: person?.version ?? 0 });
      go(base + '/characters/' + id);
    }}>
      <Field label="Номер персонажа" name="number" defaultValue={person?.number} required pattern="[0-9]+" inputMode="numeric" maxLength={32} />
      <Field label="Первая черта" name="trait1" defaultValue={person?.trait1} maxLength={256} />
      <Field label="Вторая черта" name="trait2" defaultValue={person?.trait2} maxLength={256} />
      <Field label={person?.hasCode ? 'Новый секретный код' : 'Секретный код'} name="code" type="password" autoComplete="new-password" maxLength={256} />
      {person?.hasCode && <small>Оставьте поле пустым, чтобы сохранить прежний код.</small>}
    </SubmitForm>
  </>;
}
