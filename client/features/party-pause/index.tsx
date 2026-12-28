import { useState, type FormEvent } from 'react';
import { masterPartyApi, masterRequest } from '@/entities/game';
import { Button, Field } from '@/shared/ui';

export function PartyPause({ run, pauseMinutes, refresh }: {
  run: number; pauseMinutes: number; refresh: () => Promise<void>;
}) {
  const [input, setInput] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const value = input ?? String(pauseMinutes);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const minutes = Number(value);
    if (!/^\d+$/.test(value) || minutes > 60) {
      setError('Укажите целое число минут от 0 до 60.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      await masterRequest(masterPartyApi + '/pause', { run, pauseMinutes: minutes });
      await refresh();
      setInput(null);
    } catch (reason) {
      setError((reason as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return <form className="party-pause glass-surface" onSubmit={save} noValidate>
    <Field label="Пауза между воспоминаниями, мин" inputMode="numeric" required
      value={value} readOnly={busy} error={error} aria-describedby="pause-help"
      onChange={event => { setInput(event.target.value); setError(''); }} />
    <small id="pause-help">От 0 до 60 минут. 0 отключает паузу для всех.</small>
    <Button type="submit" disabled={busy || value === String(pauseMinutes)}>
      {busy ? 'Сохраняем…' : 'Сохранить'}
    </Button>
  </form>;
}
