import { useState } from 'react';
import { masterParties, masterRequest, type Draft, PinField, type Character, type Memory } from '../../../entities/game';
import { go, partyPath } from '../../../shared/navigation';
import { Area, Field, Back, SubmitForm } from '../../../shared/ui';

export function MemoryForm({ draft, person, memory }: { draft: Draft; person: Character; memory?: Memory }) {
  const [id] = useState(() => memory?.id ?? crypto.randomUUID());
  const [kind, setKind] = useState(memory?.kind ?? 'free');
  const path = partyPath(draft.id) + '/characters/' + person.id;
  return <>
    <Back path={path}>К персонажу № {person.number}</Back>
    <h1>{memory ? 'Правка воспоминания' : 'Новое воспоминание'}</h1>
    <SubmitForm pendingLabel="Сохраняем…" label="Сохранить воспоминание" save={async data => {
      await masterRequest(masterParties + '/' + draft.id + '/characters/' + person.id + '/memories', {
        ...Object.fromEntries(data), id, version: memory?.version ?? 0, kind, pin: data.get('pin') ?? ''
      });
      go(path);
    }}>
      <Field label="Название" name="name" defaultValue={memory?.name} required maxLength={256} />
      <div className="field"><label htmlFor="memory-kind">Способ открытия</label><select id="memory-kind" value={kind} onChange={e => setKind(e.target.value as Memory['kind'])}>
        <option value="free">Свободное</option><option value="item">Предметное</option>
      </select></div>
      {kind === 'item' && <>
        <Field label="Номер предмета" name="itemNumber" defaultValue={memory?.itemNumber ?? ''} required pattern="[0-9]+" inputMode="numeric" maxLength={32} />
        <PinField autoComplete="new-password" required={memory?.kind !== 'item'} />
        {memory?.kind === 'item' && <small>Оставьте PIN пустым, чтобы сохранить прежний.</small>}
      </>}
      <Area label="Подсказка" name="hint" defaultValue={memory?.hint} />
      <Area label="Личный текст" name="body" defaultValue={memory?.body} />
    </SubmitForm>
  </>;
}
