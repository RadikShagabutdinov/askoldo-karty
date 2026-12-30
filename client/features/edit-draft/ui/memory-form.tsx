import { useState } from 'react';
import { baseTrait, MemoryProgress, masterPartyApi, PinField, requiresConfirmation, type Character, type Memory } from '@/entities/game';
import { go, partyPath } from '@/shared/navigation';
import { Area, Back, Field, Message, NativeSelectOption, SelectField, SubmitForm } from '@/shared/ui';
import { ImageField } from './image-field';
import { saveMedia } from './save-media';
import { DeleteRecord } from './delete-record';

export function MemoryForm({ person, memory, slot, run, started, refresh }: {
  person: Character; memory?: Memory; slot?: 1 | 2; run: number; started: boolean; refresh: () => Promise<void>;
}) {
  const [original] = useState(memory);
  const [id] = useState(() => original?.id ?? crypto.randomUUID());
  const [kind, setKind] = useState(original?.kind ?? (slot ? 'music' : 'free'));
  const [traitSlot, setTraitSlot] = useState(slot ?? original?.traitSlot ?? 1);
  const playerUrl = traitSlot === 1 ? person.associationUrl1 : person.associationUrl2;
  const trackUrl = original?.kind === 'music' ? original.trackUrl : playerUrl;
  const musicPrompt = 'Ты услышал свою песню?';
  const confirmationPrompt = original?.kind === kind && original.confirmationPrompt
    ? original.confirmationPrompt : kind === 'music' ? musicPrompt : '';
  const path = partyPath + (slot ? '/music' : '/characters/' + person.id);
  const memoryPath = masterPartyApi + '/characters/' + person.id + '/memories';
  const deleteLabel = original?.kind === 'music' ? 'Удалить песню' : original?.kind === 'confirmation' ? 'Удалить событие' : 'Удалить воспоминание';
  return <>
    <Back path={path}>{slot ? 'К музыке партии' : 'К персонажу № ' + person.number}</Back>
    <h1>{original ? 'Правка воспоминания' : 'Новое воспоминание'}</h1>
    {started && memory && <p className="memory-progress-details">
      <MemoryProgress available={memory.available} viewedAt={memory.viewedAt} />
    </p>}
    {(original?.id !== memory?.id || original?.version !== memory?.version) && <Message role="status">Воспоминание уже изменилось. Откройте его заново, чтобы увидеть сохранённый вариант.</Message>}
    {slot && <p className="subtitle">№ {person.number} · {baseTrait(person, slot)}</p>}
    <SubmitForm pendingLabel="Сохраняем…" label="Сохранить воспоминание" additionalActions={!started && original ? busy => <>
      {original.kind === 'music' && original.audioFile && original.trackUrl &&
        <DeleteRecord url={memoryPath + '/' + id + '/audio/delete'} run={run} version={original.version}
          path={path} label="Удалить аудиофайл" title={'Удалить аудиофайл «' + original.name + '»?'} refresh={refresh} disabled={busy}>
          <p>Файл исчезнет из музыкальной подборки. Ссылка на песню и воспоминание сохранятся.</p>
        </DeleteRecord>}
      <DeleteRecord url={memoryPath + '/' + id + '/delete'} run={run} version={original.version}
        path={path} label={deleteLabel} title={deleteLabel + ' «' + original.name + '»?'} refresh={refresh} disabled={busy}>
        <p>Запись исчезнет с карты игрока № {person.number}. Её текст и вложения будут удалены.</p>
        {original.kind === 'music' && <p>Освободится музыкальная ячейка для этой черты.</p>}
      </DeleteRecord>
    </> : undefined} save={async data => {
      await saveMedia(memoryPath, {
        id, run, version: original?.version ?? 0, kind, name: data.get('name'), hint: data.get('hint'), body: data.get('body'),
        confirmationPrompt: data.get('confirmationPrompt') ?? '',
        itemNumber: data.get('itemNumber'), pin: data.get('pin') ?? '', trackUrl: data.get('trackUrl') ?? '',
        traitSlot, removeImage: data.has('remove-image')
      }, data);
      await refresh();
      go(path);
    }}>
      <Field label={kind === 'music' ? 'Название трека' : 'Название'} name="name" defaultValue={original?.name} required maxLength={256} />
      {!slot && <SelectField label="Способ открытия" value={kind} onChange={e => setKind(e.target.value as Memory['kind'])}>
        <NativeSelectOption value="free">Свободное</NativeSelectOption>
        <NativeSelectOption value="item">Предметное</NativeSelectOption>
        <NativeSelectOption value="music">Музыкальное</NativeSelectOption>
        <NativeSelectOption value="confirmation">По подтверждению игрока</NativeSelectOption>
      </SelectField>}
      {started && original && (original.available || original.openedAt) && original.kind !== kind && <small>При смене способа открытия прежнее открытие будет сброшено.</small>}
      {kind === 'music' && <>
        {!slot && <SelectField label="Черта персонажа" name="traitSlot" value={traitSlot} onChange={event => setTraitSlot(Number(event.target.value))}>
          <NativeSelectOption value="1">{baseTrait(person, 1) || 'Первая черта'}</NativeSelectOption>
          <NativeSelectOption value="2">{baseTrait(person, 2) || 'Вторая черта'}</NativeSelectOption>
        </SelectField>}
        <Field key={original?.kind === 'music' ? original.id : traitSlot} label="Ссылка на песню" type="url" name="trackUrl"
          defaultValue={trackUrl ?? ''} maxLength={2048} />
        <Field label={original?.audioFile ? 'Заменить аудиофайл' : 'Аудиофайл для подборки'} type="file" name="audio" accept=".mp3,.m4a,.aac,.wav" />
        <small>Ссылку и аудиофайл можно добавить позже. Форматы MP3, M4A, AAC или WAV, до 40 МиБ.</small>
        {!started && original?.audioFile && !original.trackUrl && <small>Чтобы удалить только аудиофайл, сначала сохраните ссылку на песню.</small>}
      </>}
      {kind === 'item' && <>
        <Field label="Номер предмета" name="itemNumber" defaultValue={original?.itemNumber ?? ''} required pattern="[0-9]+" inputMode="numeric" maxLength={32} />
        {original?.kind === 'item' && <p className="saved-pin">{original.pin
          ? <>Сохранённый PIN <strong>{original.pin}</strong></>
          : 'Чтобы видеть PIN, введите его с наклейки и сохраните воспоминание.'}</p>}
        <PinField autoComplete="off" required={original?.kind !== 'item'} />
        {original?.kind === 'item' && <small>Оставьте поле пустым, чтобы сохранить прежний PIN.</small>}
      </>}
      {requiresConfirmation(kind) && <Area key={kind} label="Сообщение для подтверждения события" name="confirmationPrompt"
        defaultValue={confirmationPrompt} required placeholder={kind === 'music' ? musicPrompt : 'Ты почувствовал запах кофе?'} />}
      <Area label="Подсказка" name="hint" defaultValue={original?.hint} />
      <Area label="Личный текст" name="body" defaultValue={original?.body} />
      <ImageField saved={original?.imageFile} />
    </SubmitForm>
  </>;
}
