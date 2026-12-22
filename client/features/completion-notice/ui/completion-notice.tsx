import { Bell, BellRing } from 'lucide-react';
import { useRef, useState } from 'react';
import { acknowledgeCompletion, type CompletionMessage } from '@/entities/game';
import { AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogTitle, Button, Message } from '@/shared/ui';

export function CompletionNotice({ run, notice, refresh }: {
  run: number; notice: CompletionMessage; refresh: () => Promise<void>;
}) {
  const [open, setOpen] = useState(!notice.read);
  const [acknowledged, setAcknowledged] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const trigger = useRef<HTMLButtonElement>(null);
  const unread = !notice.read && !acknowledged;
  const Icon = unread ? BellRing : Bell;

  async function acknowledge() {
    setBusy(true);
    setError('');
    try {
      await acknowledgeCompletion(run);
      setAcknowledged(true);
      setOpen(false);
      await refresh();
    } catch (reason) {
      setError((reason as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return <>
    <Button ref={trigger} className="completion-notice-trigger" variant="ghost" size="icon"
      aria-label={unread ? 'Непрочитанное системное сообщение' : 'Системное сообщение'} data-unread={unread}
      onClick={() => { setError(''); setOpen(true); }}>
      <Icon aria-hidden="true" />
      {unread && <span className="completion-notice-dot" aria-hidden="true" />}
    </Button>
    <AlertDialog open={open} onOpenChange={next => { if (!busy) setOpen(next); }}>
      <AlertDialogContent className="confirmation-dialog" onCloseAutoFocus={event => {
        event.preventDefault();
        trigger.current?.focus();
      }} onEscapeKeyDown={event => { if (busy) event.preventDefault(); }}>
        <AlertDialogTitle>Системное сообщение</AlertDialogTitle>
        <AlertDialogDescription className="completion-notice-copy">{notice.message}</AlertDialogDescription>
        {error && <Message>{error}</Message>}
        <div className="confirmation-actions">
          <AlertDialogCancel className="game-button" variant="secondary" disabled={busy}>{unread ? 'Позже' : 'Закрыть'}</AlertDialogCancel>
          {unread && <Button disabled={busy} onClick={acknowledge}>{busy ? 'Сохраняем…' : 'Прочитано'}</Button>}
        </div>
      </AlertDialogContent>
    </AlertDialog>
  </>;
}
