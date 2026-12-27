import { useEffect, useMemo, useState } from 'react';
import { masterPartyApi, masterRequest, type Character } from '@/entities/game';
import { AlertDialog, AlertDialogTrigger, Button, ConfirmationContent, Message } from '@/shared/ui';

function useSecondsLeft(nextOpenAt: string | null, serverNow: string) {
  const deadline = useMemo(() => nextOpenAt
    ? performance.now() + Date.parse(nextOpenAt) - Date.parse(serverNow) : 0, [nextOpenAt, serverNow]);
  const [, tick] = useState(0);
  const remaining = Math.max(0, deadline - performance.now());
  useEffect(() => {
    if (!remaining) return;
    const timer = window.setTimeout(() => tick(value => value + 1), remaining % 1000 || 1000);
    return () => window.clearTimeout(timer);
  }, [remaining]);
  return Math.ceil(remaining / 1000);
}

export function PlayerPause({ person, run, serverNow, refresh }: {
  person: Character; run: number; serverNow: string; refresh: () => Promise<void>;
}) {
  const { nextOpenAt } = person;
  const seconds = useSecondsLeft(nextOpenAt, serverNow);
  const [confirmation, setConfirmation] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function shorten(action: 'subtract30' | 'subtract60' | 'clear') {
    if (busy || !nextOpenAt || !seconds) return;
    setBusy(true);
    setError('');
    try {
      await masterRequest(`${masterPartyApi}/characters/${person.id}/pause`, { run, expectedNextOpenAt: nextOpenAt, action });
    } catch (reason) {
      setError((reason as Error).message);
    } finally {
      setConfirmation(null);
      await refresh();
      setBusy(false);
    }
  }

  return <>
    {seconds > 0 && <div className="player-pause glass-surface">
      <div>До следующего воспоминания · <strong role="timer">
        {String(Math.floor(seconds / 60)).padStart(2, '0')}:{String(seconds % 60).padStart(2, '0')}
      </strong></div>
      <div className="player-pause-actions">
        <Button variant="secondary" disabled={busy} onClick={() => shorten('subtract30')}>−30 с</Button>
        <Button variant="secondary" disabled={busy} onClick={() => shorten('subtract60')}>−1 мин</Button>
        <AlertDialog open={confirmation !== null && confirmation === nextOpenAt} onOpenChange={open => {
          if (!busy) setConfirmation(open ? nextOpenAt : null);
        }}>
          <AlertDialogTrigger asChild><Button disabled={busy}>Обнулить</Button></AlertDialogTrigger>
          <ConfirmationContent title={`Завершить паузу персонажа № ${person.number} сейчас?`}
            busy={busy} error="" confirmLabel="Обнулить" onConfirm={() => shorten('clear')}>
            <p>После следующего открытия начнётся новая пятиминутная пауза.</p>
          </ConfirmationContent>
        </AlertDialog>
      </div>
    </div>}
    {error && <Message>{error}</Message>}
  </>;
}
