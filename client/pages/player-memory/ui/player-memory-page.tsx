import { Availability, MemoryImage, entryTitle, type PlayerEntry } from '../../../entities/game';
import { PinForm } from '../../../features/open-item';
import { Back, Card } from '../../../shared/ui';

export function PlayerMemoryPage({ run, partyId, entry, refresh }: {
  run: number; partyId: string; entry: PlayerEntry; refresh: () => Promise<void>;
}) {
  return <article>
    <Back path="map" className="card-back">К карте</Back>
    <h1>{entryTitle(entry)}</h1>
    <p className="subtitle"><Availability available={entry.body !== undefined} /></p>
    {entry.hint && <p className="memory-copy">{entry.hint}</p>}
    {entry.body !== undefined ? <><Card className="memory-body memory-copy">{entry.body || 'Текст пока не добавлен.'}</Card>
      {entry.image && <MemoryImage src={'/api/player/parties/' + partyId + '/images/' + entry.image} />}</>
      : entry.kind === 'item' ? <PinForm run={run} key={entry.id} partyId={partyId} entryId={entry.id} refresh={refresh} />
      : <p>{entry.kind === 'music' ? 'Мастер откроет воспоминание, когда зазвучит песня.' : 'Мастер откроет воспоминание после отыгрыша сцены.'}</p>}
  </article>;
}
