import { useState } from 'react';
import { masterPartyApi, masterRequest } from '../../../entities/game';

type Incomplete = { number: string; fields: string[] };

export function useStartParty(run: number, refresh: () => Promise<void>) {
  const [retry, setRetry] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [incomplete, setIncomplete] = useState<Incomplete[]>([]);

  async function start() {
    if (busy) return;
    setBusy(true);
    setError('');
    setIncomplete([]);
    setRetry(true);
    try {
      await masterRequest(masterPartyApi + '/start', { run });
      await refresh();
    } catch (reason) {
      const failure = reason as Error & { incomplete?: Incomplete[]; status?: number };
      setError(failure.message);
      setIncomplete(failure.incomplete ?? []);
      if (failure.status === 409) setRetry(false);
    } finally {
      setBusy(false);
    }
  }

  return { start, busy, retry, error, incomplete };
}
