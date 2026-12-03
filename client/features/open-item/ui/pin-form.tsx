import { useState, type FormEvent } from 'react';
import { Button } from '../../../shared/ui';
import { openItem, PinField, PlayerConnectionError } from '../../../entities/game';

export function PinForm({ run, partyId, entryId, refresh }: { run: number; partyId: string; entryId: string; refresh: () => Promise<void> }) {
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
      await openItem(partyId, entryId, run, pin);
      await refresh();
    } catch (reason) {
      if (reason instanceof PlayerConnectionError) setConnectionError(reason.message);
      else setPinError((reason as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return <form onSubmit={submit}>
    <PinField autoComplete="off" required readOnly={busy} error={pinError}
      onChange={() => { setPinError(''); setConnectionError(''); }} />
    {connectionError && <p className="message" role="alert">{connectionError}</p>}
    <Button type="submit" disabled={busy}>
      {busy ? 'Открываем…' : connectionError ? 'Повторить' : 'Открыть воспоминание'}
    </Button>
  </form>;
}
