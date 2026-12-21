import { useRef, useState, type FormEvent } from 'react';
import { masterSessionEnded } from '../../../entities/game';
import { requestHttp } from '../../../shared/api';
import {
  AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogTitle, Button, Message, PasswordField
} from '../../../shared/ui';

type PasswordError = { field?: 'currentCode' | 'newCode' | 'confirmation'; message: string };

export function ChangeMasterPassword({ open, onOpenChange, onChanged, restoreFocus }: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onChanged: () => void;
  restoreFocus: () => void;
}) {
  const form = useRef<HTMLFormElement>(null);
  const [formVersion, setFormVersion] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<PasswordError>();

  function clearForm() {
    form.current?.reset();
    setFormVersion(version => version + 1);
    setError(undefined);
  }

  function fieldError(field: NonNullable<PasswordError['field']>, message: string) {
    setError({ field, message });
    (form.current?.elements.namedItem(field) as HTMLInputElement | null)?.focus();
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const data = new FormData(event.currentTarget);
    const currentCode = String(data.get('currentCode') ?? '');
    const newCode = String(data.get('newCode') ?? '');
    const confirmation = String(data.get('confirmation') ?? '');
    setError(undefined);
    if (!currentCode.length || currentCode.length > 256) {
      fieldError('currentCode', 'Введите текущий пароль.');
      return;
    }
    if (newCode.trim().length < 5 || newCode.length > 256 || /[\r\n]/.test(newCode)) {
      fieldError('newCode', 'Введите пароль длиной от 5 до 256 символов в одну строку.');
      return;
    }
    if (newCode === currentCode) {
      fieldError('newCode', 'Новый пароль должен отличаться от текущего.');
      return;
    }
    if (confirmation !== newCode) {
      fieldError('confirmation', 'Пароли не совпадают.');
      return;
    }

    setBusy(true);
    try {
      const response = await requestHttp('/api/admin/password', { currentCode, newCode }, AbortSignal.timeout(10000));
      if (response.status === 204) {
        clearForm();
        onOpenChange(false);
        onChanged();
        return;
      }
      if (response.status === 401) {
        clearForm();
        window.dispatchEvent(new Event(masterSessionEnded));
        return;
      }
      const data = await response.json().catch(() => null);
      const message = typeof data?.error === 'string' ? data.error : '';
      if (response.status === 422) {
        fieldError('currentCode', message || 'Неверный текущий пароль.');
      } else {
        setError({ message: message || 'Не удалось изменить пароль. Попробуйте ещё раз.' });
      }
    } catch {
      setError({ message: 'Не удалось получить ответ сервера. Проверьте соединение. Пароль мог уже измениться.' });
    } finally {
      setBusy(false);
    }
  }

  return <AlertDialog open={open} onOpenChange={next => {
    if (busy) return;
    if (!next) clearForm();
    onOpenChange(next);
  }}>
    <AlertDialogContent className="confirmation-dialog" onCloseAutoFocus={event => {
      event.preventDefault();
      restoreFocus();
    }} onEscapeKeyDown={event => { if (busy) event.preventDefault(); }}>
      <AlertDialogTitle>Сменить пароль</AlertDialogTitle>
      <AlertDialogDescription asChild><div className="confirmation-description">
        <p>Остальные сеансы мастера будут завершены. Минимум 5 символов, можно использовать кириллицу.</p>
      </div></AlertDialogDescription>
      <form key={formVersion} ref={form} className="password-form" noValidate onSubmit={submit} onChange={() => setError(undefined)}>
        <PasswordField label="Текущий пароль" name="currentCode" visibilityLabel="текущий пароль" autoComplete="current-password"
          required maxLength={256} readOnly={busy} error={error?.field === 'currentCode' ? error.message : undefined} />
        <PasswordField label="Новый пароль" name="newCode" visibilityLabel="новый пароль" autoComplete="new-password"
          required minLength={5} maxLength={256} readOnly={busy} error={error?.field === 'newCode' ? error.message : undefined} />
        <PasswordField label="Повторите новый пароль" name="confirmation" visibilityLabel="подтверждение пароля" autoComplete="new-password"
          required maxLength={256} readOnly={busy} error={error?.field === 'confirmation' ? error.message : undefined} />
        {error && !error.field && <Message>{error.message}</Message>}
        <div className="confirmation-actions">
          <AlertDialogCancel className="game-button" variant="secondary" type="button" disabled={busy}>Отмена</AlertDialogCancel>
          <Button type="submit" disabled={busy}>{busy ? 'Сохраняем…' : 'Сохранить'}</Button>
        </div>
      </form>
    </AlertDialogContent>
  </AlertDialog>;
}
