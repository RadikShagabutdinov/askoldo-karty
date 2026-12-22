import { Lock, LockOpen } from 'lucide-react';
import { useEffect } from 'react';
import { Availability, MemoryImage, entryTitle, playerApi, PlayerConnectionError, viewEntry, type PlayerEntry } from '@/entities/game';
import { PinForm } from '@/features/open-item';
import { Card } from '@/shared/ui';

export function PlayerMemoryPage({ run, entry, introduction, refresh }: {
  run: number; entry: PlayerEntry; introduction: boolean; refresh: () => Promise<void>;
}) {
  const available = entry.body !== undefined;
  const { id, kind, viewVersion } = entry;
  useEffect(() => {
    if (!available || viewVersion === undefined) return;
    let pending = false;
    let done = false;
    const record = async () => {
      if (done || pending || document.visibilityState !== 'visible') return;
      pending = true;
      try {
        await viewEntry(kind, id, run, viewVersion);
        done = true;
        // Refresh even if the player has already returned to the map.
        void refresh();
      } catch (error) {
        if (!(error instanceof PlayerConnectionError)) done = true;
      } finally {
        pending = false;
      }
    };
    void record();
    const timer = window.setInterval(record, 5000);
    document.addEventListener('visibilitychange', record);
    return () => {
      done = true;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', record);
    };
  }, [available, id, kind, run, viewVersion, refresh]);
  const StatusIcon = available ? LockOpen : Lock;
  return <article className="player-memory">
    <p className="memory-status" data-locked={!available}>
      <StatusIcon aria-hidden="true" /><Availability available={available} />
    </p>
    <h1 id="memory-title" tabIndex={-1}>{entryTitle(entry)}</h1>
    {entry.hint && <p className="memory-copy">{entry.hint}</p>}
    {available ? <><Card className="memory-body memory-copy">{entry.body || 'Текст пока не добавлен.'}</Card>
      {entry.image && <MemoryImage src={playerApi + '/images/' + entry.image} />}</>
      : introduction ? <p>Остальные воспоминания можно будет открывать через 10 минут после начала партии.</p>
      : entry.kind === 'free' ? <p>Воспоминание пока недоступно.</p>
      : entry.kind === 'item' ? <PinForm run={run} key={entry.id} entryId={entry.id} refresh={refresh} />
      : <p>{entry.kind === 'music' ? 'Мастер откроет воспоминание, когда зазвучит песня.' : 'Мастер откроет воспоминание после отыгрыша сцены.'}</p>}
  </article>;
}
