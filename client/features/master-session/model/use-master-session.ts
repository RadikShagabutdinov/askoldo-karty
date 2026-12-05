import { useEffect, useState, type FormEvent } from 'react';
import { masterSessionEnded } from '../../../entities/game';
import { requestHttp } from '../../../shared/api';

type Screen = 'loading' | 'login' | 'cabinet' | 'unavailable';
const cabinetApi = '/api/admin/cabinet';
export const networkError = 'Не удалось связаться с сервером. Попробуйте ещё раз.';

export function useMasterSession(resetRoute: () => void) {
  const [screen, setScreen] = useState<Screen>('loading');
  const [code, setCode] = useState('');
  const [fieldError, setFieldError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);

  async function openCabinet() {
    try {
      const response = await requestHttp(cabinetApi, undefined, AbortSignal.timeout(10000));
      if (response.status === 401) {
        setScreen('login');
        return;
      }
      if (!response.ok) throw new Error();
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

  useEffect(() => {
    if (screen !== 'cabinet') return;
    const controller = new AbortController();
    let checking = false;
    async function checkSession() {
      if (checking || document.visibilityState !== 'visible') return;
      checking = true;
      try {
        const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(10000)]);
        const response = await requestHttp(cabinetApi, undefined, signal);
        if (!controller.signal.aborted && response.status === 401) {
          window.dispatchEvent(new Event(masterSessionEnded));
        }
      } catch {
        // Keep the cabinet available when the session check could not reach the server.
      } finally {
        checking = false;
      }
    }
    const timer = window.setInterval(checkSession, 30000);
    document.addEventListener('visibilitychange', checkSession);
    window.addEventListener('pageshow', checkSession);
    return () => {
      controller.abort();
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', checkSession);
      window.removeEventListener('pageshow', checkSession);
    };
  }, [screen]);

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
      resetRoute();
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

  return { screen, code, changeCode, fieldError, notice, busy, login, logout, retry };
}
