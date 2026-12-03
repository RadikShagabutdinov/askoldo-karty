import { useState } from 'react';
import { masterParties, masterRequest } from '../../../entities/game';
import { Button } from '../../../shared/ui';

type Incomplete = { number: string; fields: string[] };

export function StartParty({ run, partyId, refresh }: { run: number; partyId: string; refresh: () => Promise<void> }) {
  const [startPending, setStartPending] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [incomplete, setIncomplete] = useState<Incomplete[]>([]);

  async function start() {
    setBusy(true);
    setError('');
    setIncomplete([]);
    setStartPending(true);
    try {
      await masterRequest(masterParties + '/' + partyId + '/start', { run });
      await refresh();
    } catch (reason) {
      const failure = reason as Error & { incomplete?: Incomplete[]; status?: number };
      setError(failure.message);
      setIncomplete(failure.incomplete ?? []);
      if (failure.status === 409) setStartPending(false);
    } finally {
      setBusy(false);
    }
  }

  return <>
    <Button disabled={busy} onClick={start}>{busy ? 'Запускаем…' : startPending ? 'Повторить' : 'Начать партию'}</Button>
    {error && <p className="message" role="alert">{error}</p>}
    {incomplete.length > 0 && <ul>{incomplete.map(person => <li key={person.number}>
      № {person.number} · {person.fields.join(', ')}
    </li>)}</ul>}
  </>;
}
