import { useRef, useState } from 'react';
import { masterParties, masterRequest, type Draft } from '../../../entities/game';
import {
  AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogTitle, AlertDialogTrigger,
  Button, Message
} from '../../../shared/ui';

export function ResetParty({ party, refresh }: {
  party: Pick<Draft, 'id' | 'name' | 'run'>;
  refresh: () => Promise<void>;
}) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const confirm = useRef<HTMLButtonElement>(null);

  async function reset() {
    if (busy) return;
    confirm.current?.focus();
    setBusy(true);
    setError('');
    try {
      await masterRequest(masterParties + '/' + party.id + '/reset', { run: party.run });
      await refresh();
    } catch (reason) {
      setError((reason as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return <section>
    <AlertDialog open={open} onOpenChange={next => {
      if (busy) return;
      if (next) setError('');
      setOpen(next);
    }}>
      <AlertDialogTrigger asChild><Button variant="secondary">Сброс после репетиции</Button></AlertDialogTrigger>
      <AlertDialogContent className="reset-dialog" onEscapeKeyDown={event => { if (busy) event.preventDefault(); }}>
        <AlertDialogTitle>Сбросить прогресс?</AlertDialogTitle>
        <AlertDialogDescription asChild>
          <div className="reset-description">
            <p>Партия «{party.name}» вернётся в ожидание старта. Предметы, сцены и музыкальные ячейки закроются.</p>
            <p>Персонажи, ссылка, коды, вложения и исправленные тексты сохранятся.</p>
          </div>
        </AlertDialogDescription>
        {error && <Message>{error}</Message>}
        <div className="reset-actions">
          <AlertDialogCancel className="game-button" variant="secondary" disabled={busy}>Отмена</AlertDialogCancel>
          <Button ref={confirm} aria-disabled={busy} onClick={reset}>
            {busy ? 'Сбрасываем…' : 'Сбросить и ждать старта'}
          </Button>
        </div>
      </AlertDialogContent>
    </AlertDialog>
  </section>;
}
