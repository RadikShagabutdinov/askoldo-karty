import { useEffect, useState, type FormEvent } from 'react';
import { createRoot } from 'react-dom/client';
import { Button, Field } from './controls';
import { Player } from './player';
import { Cabinet } from './cabinet';
import './style.css';

type Screen = 'loading' | 'login' | 'cabinet' | 'unavailable';
const networkError = 'Не удалось связаться с сервером. Попробуйте ещё раз.';

function post(path: string, data = {}) {
  return fetch(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data)
  });
}

function App() {
  const [screen, setScreen] = useState<Screen>('loading');
  const [title, setTitle] = useState('');
  const [code, setCode] = useState('');
  const [fieldError, setFieldError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);

  async function openCabinet() {
    try {
      const response = await fetch('/api/admin/cabinet');
      if (response.status === 401) {
        setScreen('login');
        return;
      }
      if (!response.ok) throw new Error();
      setTitle((await response.json()).title);
      setScreen('cabinet');
    } catch {
      setScreen('unavailable');
    }
  }

  useEffect(() => {
    void openCabinet();
    const ended = () => { setScreen('login'); setNotice('Сеанс завершён. Войдите ещё раз.'); };
    window.addEventListener('master-session-ended', ended);
    return () => window.removeEventListener('master-session-ended', ended);
  }, []);

  async function login(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setNotice('');
    setFieldError('');
    try {
      const response = await post('/api/login', { code });
      if (response.ok) {
        setCode('');
        await openCabinet();
      } else if (response.status === 401) {
        setFieldError((await response.json()).error);
      } else {
        setNotice((await response.json()).error);
      }
    } catch {
      setNotice(networkError);
    } finally {
      setBusy(false);
    }
  }

  async function logout() {
    setBusy(true);
    setNotice('');
    try {
      const response = await post('/api/admin/logout');
      if (!response.ok && response.status !== 401) throw new Error();
      history.replaceState(null, '', location.pathname);
      setScreen('login');
    } catch {
      setNotice(networkError);
    } finally {
      setBusy(false);
    }
  }

  return <main>
    {screen === 'loading' && <p role="status">Открываем кабинет…</p>}
    {screen === 'unavailable' && <>
      <h1>Кабинет недоступен</h1>
      <p>{networkError}</p>
      <Button onClick={() => { setScreen('loading'); void openCabinet(); }}>Повторить</Button>
    </>}
    {screen === 'login' && <>
      <h1>Вход мастера</h1>
      <form onSubmit={login}>
        <Field label="Код мастера" type="password" autoComplete="current-password"
          value={code} error={fieldError} required maxLength={256} readOnly={busy}
          onChange={e => { setCode(e.target.value); setFieldError(''); setNotice(''); }} />
        <Button type="submit" disabled={busy}>{busy ? 'Входим…' : 'Войти'}</Button>
      </form>
    </>}
    {screen === 'cabinet' && <>
      <header className="masthead"><span>{title}</span>
        <Button className="quiet" disabled={busy} onClick={logout}>{busy ? 'Выходим…' : 'Выйти'}</Button>
      </header>
      <Cabinet />
    </>}
    {notice && <p className="message" role="alert">{notice}</p>}
  </main>;
}

const partyId = new URLSearchParams(location.search).get('party');
createRoot(document.getElementById('root')!).render(partyId === null ? <App /> : <Player partyId={partyId} />);
