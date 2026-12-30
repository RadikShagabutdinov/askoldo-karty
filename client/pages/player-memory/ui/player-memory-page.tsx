import { Lock, LockOpen } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Availability, MemoryImage, entryTitle, openEntry, playerApi, PlayerConnectionError, PlayerMemoryWaitError, requiresConfirmation, viewEntry, type PlayerEntry } from '@/entities/game';
import { PinForm } from '@/features/open-item';
import { Button, Card, Message } from '@/shared/ui';
import { MusicAssociationForm } from './music-association-form';

function OpenEntryAction({ run, entry, refresh, onWait }: {
  run: number; entry: PlayerEntry; refresh: () => Promise<void>; onWait: (message: string) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function open() {
    if (busy || entry.kind === 'item' || entry.openVersion === undefined) return;
    setBusy(true);
    setError('');
    try {
      await openEntry(entry.kind, entry.id, run, entry.openVersion);
      await refresh();
    } catch (reason) {
      if (reason instanceof PlayerMemoryWaitError) onWait(reason.message);
      else setError((reason as Error).message);
      await refresh();
    } finally {
      setBusy(false);
    }
  }

  return <>
    <Button disabled={busy || entry.openVersion === undefined} onClick={open}>
      {busy ? 'Открываем…' : requiresConfirmation(entry.kind) ? 'Да, подтверждаю' : 'Открыть воспоминание'}
    </Button>
    {error && <Message>{error}</Message>}
  </>;
}

export function PlayerMemoryPage({ run, entry, refresh, onWait }: {
  run: number; entry: PlayerEntry; refresh: () => Promise<void>; onWait: (message: string) => void;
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
    {entry.kind === 'item' && entry.name && <p>Предмет № {entry.itemNumber}</p>}
    {entry.hint.trim() && <p className="memory-copy">{entry.hint}</p>}
    {available ? <><Card className="memory-body memory-copy">{entry.body || 'Текст пока не добавлен.'}</Card>
      {entry.image && <MemoryImage src={playerApi + '/images/' + entry.image} />}
      {entry.musicAssociations && <MusicAssociationForm key={entry.id} run={run} entryId={entry.id}
        saved={entry.musicAssociations} refresh={refresh} />}</>
      : <>
        {!entry.openable && <p>{entry.queued ? 'Воспоминание ждёт своей очереди.'
          : entry.kind === 'music' ? 'Мастер разрешит открыть воспоминание, когда зазвучит песня.'
          : entry.kind === 'scene' ? 'Мастер разрешит открыть воспоминание после отыгрыша сцены.' : 'Воспоминание пока недоступно.'}</p>}
        {entry.confirmationPrompt && entry.openable &&
          <p className="memory-copy">{entry.confirmationPrompt}</p>}
        {entry.openable && (entry.kind === 'item' ? <PinForm run={run} key={entry.id} entryId={entry.id} refresh={refresh} onWait={onWait} />
          : <OpenEntryAction key={entry.id + '/' + entry.openVersion} run={run} entry={entry} refresh={refresh} onWait={onWait} />)}
      </>}
  </article>;
}
