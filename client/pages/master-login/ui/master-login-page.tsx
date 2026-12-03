import type { FormEventHandler } from 'react';
import { Button, Field } from '../../../shared/ui';

export function MasterLoginPage({ code, changeCode, fieldError, busy, login }: {
  code: string; changeCode: (value: string) => void; fieldError: string; busy: boolean; login: FormEventHandler;
}) {
  return <>
    <h1>Вход мастера</h1>
    <form onSubmit={login}>
      <Field label="Код мастера" type="password" autoComplete="current-password"
        value={code} error={fieldError} required maxLength={256} readOnly={busy}
        onChange={event => changeCode(event.target.value)} />
      <Button type="submit" disabled={busy}>{busy ? 'Входим…' : 'Войти'}</Button>
    </form>
  </>;
}
