import { useCallback, useEffect, useRef, useState } from 'react';

export function useRefresh<T>(load: () => Promise<T>, poll: boolean | ((value: T) => boolean)) {
  const [value, setValue] = useState<T>();
  const [error, setError] = useState('');
  const generation = useRef(0);
  const pending = useRef(false);

  const refresh = useCallback(async () => {
    const request = ++generation.current;
    pending.current = true;
    try {
      const data = await load();
      if (generation.current === request) {
        setValue(data);
        setError('');
      }
    } catch (reason) {
      if (generation.current === request) setError((reason as Error).message);
    } finally {
      if (generation.current === request) pending.current = false;
    }
  }, [load]);

  useEffect(() => {
    void refresh();
    return () => { generation.current++; pending.current = false; };
  }, [refresh]);

  const polling = typeof poll === 'function' ? value !== undefined && poll(value) : poll;
  useEffect(() => {
    if (!polling) return;
    const update = () => {
      if (document.visibilityState === 'visible' && !pending.current) void refresh();
    };
    const timer = window.setInterval(update, 5000);
    document.addEventListener('visibilitychange', update);
    window.addEventListener('pageshow', update);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', update);
      window.removeEventListener('pageshow', update);
    };
  }, [polling, refresh]);
  function reset(data: T) {
    generation.current++;
    pending.current = false;
    setValue(data);
    setError('');
  }

  return { value, error, refresh, reset };
}
