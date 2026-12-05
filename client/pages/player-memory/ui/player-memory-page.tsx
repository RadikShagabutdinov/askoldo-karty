import { Lock, LockOpen } from 'lucide-react';
import { Availability, MemoryImage, entryTitle, playerApi, type PlayerEntry } from '../../../entities/game';
import { PinForm } from '../../../features/open-item';
import { Card } from '../../../shared/ui';

export function PlayerMemoryPage({ run, entry, refresh }: {
  run: number; entry: PlayerEntry; refresh: () => Promise<void>;
}) {
  const available = entry.body !== undefined;
  const StatusIcon = available ? LockOpen : Lock;
  return <article className="player-memory">
    <p className="memory-status" data-locked={!available}>
      <StatusIcon aria-hidden="true" /><Availability available={available} />
    </p>
    <h1 id="memory-title" tabIndex={-1}>{entryTitle(entry)}</h1>
    {entry.hint && <p className="memory-copy">{entry.hint}</p>}
    {available ? <><Card className="memory-body memory-copy">{entry.body || 'Текст пока не добавлен.'}</Card>
      {entry.image && <MemoryImage src={playerApi + '/images/' + entry.image} />}</>
      : entry.kind === 'item' ? <PinForm run={run} key={entry.id} entryId={entry.id} refresh={refresh} />
      : <p>{entry.kind === 'music' ? 'Мастер откроет воспоминание, когда зазвучит песня.' : 'Мастер откроет воспоминание после отыгрыша сцены.'}</p>}
  </article>;
}
