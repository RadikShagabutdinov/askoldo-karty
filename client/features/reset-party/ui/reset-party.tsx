import { useRef, useState } from 'react';
import { masterPartyApi, masterRequest } from '../../../entities/game';
import {
  AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogTitle,
  Button, Message
} from '../../../shared/ui';

export function ResetParty({ run, refresh, open, onOpenChange, restoreFocus }: {
  run: number;
  refresh: () => Promise<void>;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  restoreFocus: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const confirm = useRef<HTMLButtonElement>(null);

  async function reset() {
    if (busy) return;
    confirm.current?.focus();
    setBusy(true);
    setError('');
    try {
      await masterRequest(masterPartyApi + '/reset', { run });
      await refresh();
    } catch (reason) {
      setError((reason as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return <AlertDialog open={open} onOpenChange={next => {
    if (busy) return;
    if (!next) setError('');
    onOpenChange(next);
  }}>
    <AlertDialogContent className="reset-dialog" onEscapeKeyDown={event => { if (busy) event.preventDefault(); }}
      onCloseAutoFocus={event => {
        event.preventDefault();
        restoreFocus();
      }}>
      <AlertDialogTitle>Сбросить прогресс?</AlertDialogTitle>
      <AlertDialogDescription asChild>
        <div className="reset-description">
          <p>Партия вернётся в ожидание старта. Предметы, сцены и музыкальные ячейки закроются.</p>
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
  </AlertDialog>;
}
