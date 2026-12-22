import { useState } from 'react';
import { masterPartyApi, masterRequest } from '@/entities/game';
import { Button, Message } from '@/shared/ui';

export function OpenMemory({ run, id, version, refresh }: {
  run: number; id: string; version: number; refresh: () => Promise<void>;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function open() {
    setBusy(true);
    setError('');
    try {
      await masterRequest(masterPartyApi + '/music/' + id + '/open', { run, version });
      await refresh();
    } catch (reason) {
      const failure = reason as Error & { status?: number };
      if (failure.status === 409 || failure.status === 404) await refresh();
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  return <>
    <Button disabled={busy} onClick={open}>{busy ? 'Открываем…' : error ? 'Повторить' : 'Открыть воспоминание'}</Button>
    {error && <Message className="music-error">{error}</Message>}
  </>;
}
