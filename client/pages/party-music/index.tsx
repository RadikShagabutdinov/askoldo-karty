import { useState } from 'react';
import { baseTrait, masterPartyApi, type Draft } from '@/entities/game';
import { OpenMemory } from '@/features/open-memory';
import { partyPath } from '@/shared/navigation';
import { ActionLink, Disclosure, Field, ListItem } from '@/shared/ui';

export function PartyMusic({ draft, refresh }: { draft: Draft; refresh: () => Promise<void> }) {
  const [query, setQuery] = useState('');
  const base = partyPath;
  const api = masterPartyApi;
  const rows = draft.people.flatMap(person => ([1, 2] as const).map(slot => {
    const song = draft.memories.find(m => m.characterId === person.id && m.traitSlot === slot);
    const trait = baseTrait(person, slot) || 'Черта ' + slot;
    return { person, slot, trait, song, playerUrl: person[`associationUrl${slot}`] };
  }));
  const missing = rows.filter(row => !row.song?.audioFile);
  const ready = rows.length - missing.length;
  const needle = query.trim().toLocaleLowerCase('ru');
  const visible = rows.filter(({ person, song }) => person.number.includes(needle) || song?.name.toLocaleLowerCase('ru').includes(needle));
  return <>
    <p className="subtitle">Готово файлов · {ready} из {rows.length}</p>
    {missing.length > 0 && <Disclosure label={'Каких файлов не хватает · ' + missing.length}>
      <ul>{missing.map(({ person, slot, trait, song }) => <li key={person.id + slot}>№ {person.number} · {trait}{song && ' · ' + song.name}</li>)}</ul>
    </Disclosure>}
    {ready > 0 && <ActionLink href={api + '/music.zip'} download>Скачать подборку</ActionLink>}
    {rows.length ? <section>
      <Field label="Найти по названию или номеру персонажа" type="search" value={query} onChange={e => setQuery(e.target.value)} />
      <div className="rows">{visible.map(({ person, slot, trait, song, playerUrl }) => <ListItem className="music-row" key={person.id + slot}>
        <div className="music-details">
          <small>№ {person.number} · {trait}</small>
          {song?.name || (playerUrl ? 'Ссылка получена' : 'Ждём песню')}
          {song && <small>{song.audioFile ? 'Файл готов' : song.trackUrl || playerUrl ? 'Нужен аудиофайл' : 'Нет ссылки и аудиофайла'}</small>}
          {song?.trackUrl && song.trackUrl !== playerUrl && <ActionLink target="_blank" rel="noreferrer" href={song.trackUrl}>Открыть трек</ActionLink>}
          {playerUrl && <ActionLink target="_blank" rel="noreferrer" href={playerUrl}>Открыть ссылку игрока</ActionLink>}
        </div>
        <div className="music-actions">
          <ActionLink href={'#' + base + '/music/' + person.id + '/' + slot}>
            {song ? 'Изменить' : playerUrl ? 'Создать воспоминание' : 'Добавить песню'}</ActionLink>
          {draft.startedAt && song && (song.openedAt ? <small role="status">{song.available ? 'Воспоминание открыто' : 'Разрешено · игрок ещё не открыл'}</small> :
            <OpenMemory key={song.id} run={draft.run} id={song.id} version={song.version} refresh={refresh} />)}
        </div>
      </ListItem>)}</div>
      {!visible.length && <p>Совпадений нет.</p>}
    </section> : <p>Добавьте персонажа, чтобы подготовить его песни.</p>}
  </>;
}
