import { useState, type FormEvent } from 'react';
import { Button, Message } from '@/shared/ui';
import { openItem, PinField, PlayerConnectionError, PlayerMemoryWaitError } from '@/entities/game';

export function PinForm({ run, entryId, refresh, onWait }: {
  run: number; entryId: string; refresh: () => Promise<void>; onWait: (message: string) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [pinError, setPinError] = useState('');
  const [connectionError, setConnectionError] = useState('');

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const pin = new FormData(event.currentTarget).get('pin');
    setBusy(true);
    setPinError('');
    setConnectionError('');
    try {
      await openItem(entryId, run, pin);
      await refresh();
    } catch (reason) {
      if (reason instanceof PlayerMemoryWaitError) {
        onWait(reason.message);
        await refresh();
      } else if (reason instanceof PlayerConnectionError) setConnectionError(reason.message);
      else {
        setPinError((reason as Error).message);
        await refresh();
      }
    } finally {
      setBusy(false);
    }
  }

  return <form onSubmit={submit}>
    <PinField autoComplete="off" required readOnly={busy} error={pinError}
      onChange={() => { setPinError(''); setConnectionError(''); }} />
    {connectionError && <Message>{connectionError}</Message>}
    <Button type="submit" disabled={busy}>
      {busy ? 'Открываем…' : connectionError ? 'Повторить' : 'Открыть воспоминание'}
    </Button>
  </form>;
}
