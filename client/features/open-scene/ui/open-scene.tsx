import { useState } from 'react';
import { masterParties, masterRequest } from '../../../entities/game';
import { Button } from '../../../shared/ui';

export function OpenScene({ partyId, sceneId, refresh }: {
  partyId: string; sceneId: string; refresh: () => Promise<void>;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function open() {
    setBusy(true);
    setError('');
    try {
      await masterRequest(masterParties + '/' + partyId + '/scenes/' + sceneId + '/open', {});
      await refresh();
    } catch (reason) {
      setError((reason as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return <>
    <Button disabled={busy} onClick={open}>{busy ? 'Открываем…' : error ? 'Повторить' : 'Открыть сцену'}</Button>
    {error && <p className="message scene-error" role="alert">{error}</p>}
  </>;
}
