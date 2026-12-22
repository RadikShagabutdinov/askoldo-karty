import { useState, type FormEvent } from 'react';
import { masterPartyApi, masterRequest } from '@/entities/game';
import { AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogTitle, Area, Button, Message } from '@/shared/ui';

export function GameMessagesEditor({ run, openingWaitMessage, completionMessage, close, refresh, restoreFocus }: {
  run: number; openingWaitMessage: string; completionMessage: string; close: () => void; refresh: () => Promise<void>; restoreFocus: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const data = new FormData(event.currentTarget);
    setBusy(true);
    setError('');
    try {
      await masterRequest(masterPartyApi + '/messages', {
        run, openingWaitMessage: String(data.get('openingWaitMessage') ?? '').trim(),
        completionMessage: String(data.get('completionMessage') ?? '').trim()
      });
      await refresh();
      close();
    } catch (reason) {
      setError((reason as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return <AlertDialog open onOpenChange={next => { if (!next && !busy) close(); }}>
    <AlertDialogContent className="confirmation-dialog" onCloseAutoFocus={event => {
      event.preventDefault();
      restoreFocus();
    }} onEscapeKeyDown={event => { if (busy) event.preventDefault(); }}>
      <AlertDialogTitle>Игровые сообщения</AlertDialogTitle>
      <AlertDialogDescription className="completion-notice-copy">Настройте сообщения, которые увидят игроки во время партии.</AlertDialogDescription>
      <form className="completion-message-form" onSubmit={submit}>
        <Area label="Сообщение при попытке вспомнить слишком рано" name="openingWaitMessage" required maxLength={4000} rows={4} defaultValue={openingWaitMessage} readOnly={busy} />
        <Area label="Сообщение при полном восстановлении памяти" name="completionMessage" required maxLength={4000} rows={4} defaultValue={completionMessage} readOnly={busy} />
        {error && <Message>{error}</Message>}
        <div className="confirmation-actions">
          <AlertDialogCancel className="game-button" variant="secondary" disabled={busy}>Отмена</AlertDialogCancel>
          <Button type="submit" disabled={busy}>{busy ? 'Сохраняем…' : 'Сохранить'}</Button>
        </div>
      </form>
    </AlertDialogContent>
  </AlertDialog>;
}
