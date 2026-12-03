import { Availability, type Character, type EditableEntry } from '../../../entities/game';
import { MemoryEditor } from '../../../features/edit-live-memory';
import { PlayerCode } from '../../../features/reveal-player-code';
import { partyPath } from '../../../shared/navigation';
import { Back, Row } from '../../../shared/ui';

export function RunningCharacter({ run, partyId, person, entries, entry }: {
  run: number; partyId: string; person: Character; entries: EditableEntry[]; entry?: EditableEntry;
}) {
  if (entry) {
    return <MemoryEditor run={run} key={entry.source + '/' + entry.id} entry={entry} partyId={partyId} characterId={person.id} />;
  }
  const base = partyPath(partyId);
  const path = base + '/characters/' + person.id;
  return <>
    <Back path={base}>К партии</Back>
    <h1>Персонаж № {person.number}</h1>
    <p className="subtitle">{person.trait1} · {person.trait2}</p>
    <PlayerCode key={person.id} partyId={partyId} person={person} />
    <section>
      <h2>Воспоминания</h2>
      {!entries.length && <p>На карте пока нет воспоминаний.</p>}
      <div className="rows">{entries.map(item => <Row key={item.source + '/' + item.id} title={item.name}
        detail={<Availability available={item.available} />} path={path + '/entries/' + item.source + '/' + item.id} />)}</div>
    </section>
  </>;
}
