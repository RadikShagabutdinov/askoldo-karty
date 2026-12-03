import { useState } from 'react';
import { masterParties, masterRequest } from '../../../entities/game';
import { Button } from '../../../shared/ui';

export function OpenMemory({ run, partyId, kind, id, refresh }: {
  run: number; partyId: string; kind: 'scene' | 'music'; id: string; refresh: () => Promise<void>;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function open() {
    setBusy(true);
    setError('');
    try {
      await masterRequest(masterParties + '/' + partyId + (kind === 'scene' ? '/scenes/' : '/music/') + id + '/open', { run });
      await refresh();
    } catch (reason) {
      setError((reason as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return <>
    <Button disabled={busy} onClick={open}>{busy ? 'Открываем…' : error ? 'Повторить' : kind === 'scene' ? 'Открыть сцену' : 'Открыть воспоминание'}</Button>
    {error && <p className="message scene-error" role="alert">{error}</p>}
  </>;
}
