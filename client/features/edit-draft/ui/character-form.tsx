import { useState } from 'react';
import { baseTrait, masterPartyApi, masterRequest, PlayerCodeField, type Character } from '@/entities/game';
import { go, partyPath } from '@/shared/navigation';
import { Field, Back, Message, SubmitForm } from '@/shared/ui';
import { DeleteRecord } from './delete-record';

export function CharacterForm({ person, run, started, refresh }: { person?: Character; run: number; started: boolean; refresh: () => Promise<void> }) {
  const [original] = useState(person);
  const [id] = useState(() => original?.id ?? crypto.randomUUID());
  const path = partyPath + '/characters';
  return <>
    <Back path={original ? path + '/' + id : path}>{original ? 'К персонажу' : 'К игрокам'}</Back>
    <h1>{original ? 'Карточка персонажа' : 'Новый персонаж'}</h1>
    {original?.version !== person?.version && <Message role="status">Карточка уже изменилась. Откройте её заново, чтобы увидеть сохранённый вариант.</Message>}
    <SubmitForm pendingLabel="Сохраняем…" label="Сохранить персонажа" additionalActions={!started && original ? busy =>
      <DeleteRecord url={masterPartyApi + '/characters/' + id + '/delete'} run={run} version={original.version}
        path={path} label="Удалить игрока" title={'Удалить игрока № ' + original.number + '?'} refresh={refresh} disabled={busy}>
        <p>Все воспоминания, песни, личные фрагменты сцен и данные для входа этого игрока будут удалены. Сами сцены сохранятся.</p>
      </DeleteRecord> : undefined} save={async data => {
      await masterRequest(masterPartyApi + '/characters', { ...Object.fromEntries(data), id, run, version: original?.version ?? 0 });
      await refresh();
      go(path + '/' + id);
    }}>
      <Field label="Номер персонажа" name="number" defaultValue={original?.number} required pattern="[0-9]+" inputMode="numeric" maxLength={32} />
      <Field label="Первая черта" name="trait1" defaultValue={baseTrait(original, 1)} maxLength={256} />
      <Field label="Вторая черта" name="trait2" defaultValue={baseTrait(original, 2)} maxLength={256} />
      <PlayerCodeField label={original?.hasCode ? 'Новый секретный код (4 цифры)' : 'Секретный код (4 цифры)'} autoComplete="new-password" />
      {original?.hasCode && <small>Оставьте поле пустым, чтобы сохранить прежний код.</small>}
    </SubmitForm>
  </>;
}
