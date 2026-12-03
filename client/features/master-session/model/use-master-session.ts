import { useEffect, useState, type FormEvent } from 'react';
import { masterSessionEnded } from '../../../entities/game';
import { requestHttp } from '../../../shared/api';

type Screen = 'loading' | 'login' | 'cabinet' | 'unavailable';
export const networkError = 'Не удалось связаться с сервером. Попробуйте ещё раз.';

export function useMasterSession(clearHash: () => void) {
  const [screen, setScreen] = useState<Screen>('loading');
  const [title, setTitle] = useState('');
  const [code, setCode] = useState('');
  const [fieldError, setFieldError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);

  async function openCabinet() {
    try {
      const response = await requestHttp('/api/admin/cabinet');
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
    window.addEventListener(masterSessionEnded, ended);
    return () => window.removeEventListener(masterSessionEnded, ended);
  }, []);

  async function login(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setNotice('');
    setFieldError('');
    try {
      const response = await requestHttp('/api/login', { code });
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
      const response = await requestHttp('/api/admin/logout', {});
      if (!response.ok && response.status !== 401) throw new Error();
      clearHash();
      setScreen('login');
    } catch {
      setNotice(networkError);
    } finally {
      setBusy(false);
    }
  }

  function changeCode(value: string) {
    setCode(value);
    setFieldError('');
    setNotice('');
  }

  function retry() {
    setScreen('loading');
    void openCabinet();
  }

  return { screen, title, code, changeCode, fieldError, notice, busy, login, logout, retry };
}
