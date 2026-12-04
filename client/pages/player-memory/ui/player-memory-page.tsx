import { Lock } from 'lucide-react';
import { Availability, MemoryImage, entryTitle, type PlayerEntry } from '../../../entities/game';
import { PinForm } from '../../../features/open-item';
import { Card } from '../../../shared/ui';

export function PlayerMemoryPage({ run, partyId, entry, refresh }: {
  run: number; partyId: string; entry: PlayerEntry; refresh: () => Promise<void>;
}) {
  const available = entry.body !== undefined;
  return <article className="player-memory">
    <p className="memory-status" data-locked={!available}>
      {!available && <Lock aria-hidden="true" />}<Availability available={available} />
    </p>
    <h1 id="memory-title" tabIndex={-1}>{entryTitle(entry)}</h1>
    {entry.hint && <p className="memory-copy">{entry.hint}</p>}
    {available ? <><Card className="memory-body memory-copy">{entry.body || 'Текст пока не добавлен.'}</Card>
      {entry.image && <MemoryImage src={'/api/player/parties/' + partyId + '/images/' + entry.image} />}</>
      : entry.kind === 'item' ? <PinForm run={run} key={entry.id} partyId={partyId} entryId={entry.id} refresh={refresh} />
      : <p>{entry.kind === 'music' ? 'Мастер откроет воспоминание, когда зазвучит песня.' : 'Мастер откроет воспоминание после отыгрыша сцены.'}</p>}
  </article>;
}
