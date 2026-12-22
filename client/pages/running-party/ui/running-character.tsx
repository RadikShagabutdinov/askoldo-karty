import { Availability, type Character, type Draft, type EditableEntry } from '@/entities/game';
import { MemoryEditor } from '@/features/edit-live-memory';
import { PlayerCode } from '@/features/reveal-player-code';
import { partyPath } from '@/shared/navigation';
import { ActionLink, Back, Row } from '@/shared/ui';

export function RunningCharacter({ draft, person, entries, entry, refresh }: {
  draft: Draft; person: Character; entries: EditableEntry[]; entry?: EditableEntry; refresh: () => Promise<void>;
}) {
  if (entry) {
    const scene = draft.scenes.find(item => item.id === entry.id)!;
    return <MemoryEditor run={draft.run} key={entry.id} entry={entry} characterId={person.id}
      refresh={refresh} sceneVersion={scene.version} />;
  }
  const base = partyPath;
  const path = base + '/characters/' + person.id;
  return <>
    <Back path={base + '/characters'}>К игрокам</Back>
    <h1>Персонаж № {person.number}</h1>
    <p className="subtitle">{[person.trait1, person.trait2].filter(Boolean).join(' · ') || 'Черты пока не указаны'}</p>
    <ActionLink href={'#' + path + '/edit'}>Изменить карточку</ActionLink>
    <PlayerCode key={person.id + '/' + person.version} person={person} />
    <section>
      <div className="section-head"><h2>Воспоминания</h2>
        <ActionLink href={'#' + path + '/memories/new'}>Добавить воспоминание</ActionLink></div>
      {!entries.length && <p>На карте пока нет воспоминаний.</p>}
      <div className="rows">{entries.map(item => <Row key={item.source + '/' + item.id} title={item.name}
        detail={<Availability available={item.available} />} path={path + '/entries/' + item.source + '/' + item.id} />)}</div>
    </section>
  </>;
}
