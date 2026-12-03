import { loginPlayer } from '../../../entities/game';
import { Field, SubmitForm } from '../../../shared/ui';

export function PlayerLoginPage({ partyId, refresh }: { partyId: string; refresh: () => Promise<void> }) {
  return <>
    <h1>Вход в партию</h1>
    <SubmitForm label="Войти" pendingLabel="Входим…" save={async data => {
      await loginPlayer(partyId, { number: data.get('number'), code: data.get('code') });
      await refresh();
    }}>
      <Field label="Номер персонажа" name="number" inputMode="numeric" pattern="[0-9]+" maxLength={32} autoComplete="username" required />
      <Field label="Секретный код" name="code" type="password" maxLength={256} autoComplete="current-password" required />
    </SubmitForm>
  </>;
}

export function PlayerWaitingPage() {
  return <h1>Партия ещё не началась</h1>;
}
