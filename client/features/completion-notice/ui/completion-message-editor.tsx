import { useState, type FormEvent } from 'react';
import { masterPartyApi, masterRequest } from '@/entities/game';
import { AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogTitle, Area, Button, Message } from '@/shared/ui';

export function CompletionMessageEditor({ run, message, close, refresh, restoreFocus }: {
  run: number; message: string; close: () => void; refresh: () => Promise<void>; restoreFocus: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = String(new FormData(event.currentTarget).get('message') ?? '').trim();
    setBusy(true);
    setError('');
    try {
      await masterRequest(masterPartyApi + '/completion-message', { run, message: text });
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
      <AlertDialogTitle>Сообщение при восстановлении памяти</AlertDialogTitle>
      <AlertDialogDescription className="completion-notice-copy">Игрок увидит этот текст, когда откроет все свои воспоминания и события.</AlertDialogDescription>
      <form className="completion-message-form" onSubmit={submit}>
        <Area label="Текст сообщения" name="message" required maxLength={4000} rows={5} defaultValue={message} readOnly={busy} />
        {error && <Message>{error}</Message>}
        <div className="confirmation-actions">
          <AlertDialogCancel className="game-button" variant="secondary" disabled={busy}>Отмена</AlertDialogCancel>
          <Button type="submit" disabled={busy}>{busy ? 'Сохраняем…' : 'Сохранить'}</Button>
        </div>
      </form>
    </AlertDialogContent>
  </AlertDialog>;
}
