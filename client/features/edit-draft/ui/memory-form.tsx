import { useState } from 'react';
import { masterParties, type Draft, PinField, type Character, type Memory } from '../../../entities/game';
import { go, partyPath } from '../../../shared/navigation';
import { Area, Field, Back, SubmitForm } from '../../../shared/ui';
import { ImageField } from './image-field';
import { saveMedia } from './save-media';

export function MemoryForm({ draft, person, memory, slot }: { draft: Draft; person: Character; memory?: Memory; slot?: 1 | 2 }) {
  const [id] = useState(() => memory?.id ?? crypto.randomUUID());
  const [kind, setKind] = useState(memory?.kind ?? (slot ? 'music' : 'free'));
  const path = partyPath(draft.id) + (slot ? '/music' : '/characters/' + person.id);
  return <>
    <Back path={path}>{slot ? 'К музыке партии' : 'К персонажу № ' + person.number}</Back>
    <h1>{memory ? 'Правка воспоминания' : 'Новое воспоминание'}</h1>
    {slot && <p className="subtitle">№ {person.number} · {slot === 1 ? person.trait1 : person.trait2}</p>}
    <SubmitForm pendingLabel="Сохраняем…" label="Сохранить воспоминание" save={async data => {
      await saveMedia(masterParties + '/' + draft.id + '/characters/' + person.id + '/memories', {
        id, version: memory?.version ?? 0, kind, name: data.get('name'), hint: data.get('hint'), body: data.get('body'),
        itemNumber: data.get('itemNumber'), pin: data.get('pin') ?? '', trackUrl: data.get('trackUrl') ?? '',
        traitSlot: slot ?? Number(data.get('traitSlot')), removeImage: data.has('remove-image')
      }, data);
      go(path);
    }}>
      <Field label={kind === 'music' ? 'Название трека' : 'Название'} name="name" defaultValue={memory?.name} required maxLength={256} />
      {!slot && <div className="field"><label htmlFor="memory-kind">Способ открытия</label><select id="memory-kind" value={kind} onChange={e => setKind(e.target.value as Memory['kind'])}>
        <option value="free">Свободное</option><option value="item">Предметное</option><option value="music">Музыкальное</option>
      </select></div>}
      {kind === 'music' && <>
        {!slot && <label className="field">Черта персонажа<select name="traitSlot" defaultValue={memory?.traitSlot ?? 1}>
          <option value="1">{person.trait1 || 'Первая черта'}</option>
          <option value="2">{person.trait2 || 'Вторая черта'}</option>
        </select></label>}
        <Field label="Ссылка на песню" type="url" name="trackUrl" defaultValue={memory?.trackUrl ?? ''} maxLength={2048} />
        <Field label={memory?.audioFile ? 'Заменить аудиофайл' : 'Аудиофайл для подборки'} type="file" name="audio" accept=".mp3,.m4a,.aac,.wav" />
        <small>MP3, M4A, AAC или WAV, до 40 МиБ. Можно сохранить ссылку и добавить файл позже.</small>
      </>}
      {kind === 'item' && <>
        <Field label="Номер предмета" name="itemNumber" defaultValue={memory?.itemNumber ?? ''} required pattern="[0-9]+" inputMode="numeric" maxLength={32} />
        <PinField autoComplete="new-password" required={memory?.kind !== 'item'} />
        {memory?.kind === 'item' && <small>Оставьте PIN пустым, чтобы сохранить прежний.</small>}
      </>}
      <Area label="Подсказка" name="hint" defaultValue={memory?.hint} />
      <Area label="Личный текст" name="body" defaultValue={memory?.body} />
      <ImageField partyId={draft.id} saved={memory?.imageFile} />
    </SubmitForm>
  </>;
}
