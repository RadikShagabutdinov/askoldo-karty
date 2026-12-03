import { useCallback, useEffect, useState } from 'react';
import { Button, Field } from './controls';
import { SaveForm } from './draft-forms';
import { useRefresh } from './refresh';

type Entry = {
  id: string; kind: 'free' | 'item' | 'scene'; name: string; hint: string;
  itemNumber: string | null; body?: string;
};
type Card = { status: 'waiting' } | {
  status: 'started'; number: string; trait1: string; trait2: string; entries: Entry[];
};

async function playerRequest<T>(path: string, body?: Record<string, unknown>): Promise<T> {
  let response: Response;
  try {
    response = await fetch(path, {
      signal: AbortSignal.timeout(10000),
      ...(body && { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
    });
  } catch {
    throw new Error('Не удалось связаться с сервером. Проверьте соединение.');
  }
  if (response.status === 204) return undefined as T;
  if (response.status === 401 && body === undefined) return null as T;
  const data = await response.json().catch(() => null);
  if (!response.ok || !data) throw new Error(data?.error ?? 'Не удалось получить ответ сервера.');
  return data;
}

function entryKey(entry: Entry) { return entry.kind + '/' + entry.id; }
function entryTitle(entry: Entry) { return entry.kind === 'item' ? 'Предмет № ' + entry.itemNumber : entry.name; }
function availability(entry: Entry) { return entry.kind === 'free' ? 'Доступно' : 'Закрыто'; }

export function Player({ partyId }: { partyId: string }) {
  const base = '/api/player/parties/' + encodeURIComponent(partyId);
  const load = useCallback(() => playerRequest<Card | null>(base + '/card'), [base]);
  const { value: card, refresh, error, reset } = useRefresh(load, true);
  const [hash, setHash] = useState(location.hash);
  const [notice, setNotice] = useState('');
  const [leaving, setLeaving] = useState(false);

  useEffect(() => {
    const update = () => { setHash(location.hash); window.scrollTo(0, 0); };
    window.addEventListener('hashchange', update);
    return () => window.removeEventListener('hashchange', update);
  }, []);

  async function logout() {
    setNotice('');
    setLeaving(true);
    try {
      await playerRequest(base + '/logout', {});
      history.replaceState(null, '', location.pathname + location.search);
      setHash('');
      reset(null);
    } catch (reason) {
      setNotice((reason as Error).message);
    } finally {
      setLeaving(false);
    }
  }

  const entry = card?.status === 'started' && card.entries.find(item => '#entry/' + entryKey(item) === hash);
  return <main className="player">
    {card && <header className="masthead">
      <span>Аскольдо карты</span>
      <Button className="quiet" disabled={leaving} onClick={logout}>Выйти из карты</Button>
    </header>}
    {(error || notice) && <div className="connection">
      <p className="message" role="alert">{notice || error}</p>
      <Button className="secondary" onClick={notice ? logout : refresh}>Повторить</Button>
    </div>}
    {card === undefined && !error && <p role="status">Открываем партию…</p>}
    {card === null && <>
      <h1>Вход в партию</h1>
      <SaveForm label="Войти" save={async data => {
        await playerRequest(base + '/login', { number: data.get('number'), code: data.get('code') });
        await refresh();
      }}>
        <Field label="Номер персонажа" name="number" inputMode="numeric" pattern="[0-9]+" maxLength={32} autoComplete="username" required />
        <Field label="Секретный код" name="code" type="password" maxLength={256} autoComplete="current-password" required />
      </SaveForm>
    </>}
    {card?.status === 'waiting' && <h1>Партия ещё не началась</h1>}
    {card?.status === 'started' && (entry ? <article>
      <a className="back card-back" href="#map">← К карте</a>
      <h1>{entryTitle(entry)}</h1>
      <p className="subtitle">{availability(entry)}</p>
      {entry.hint && <p className="memory-copy">{entry.hint}</p>}
      {entry.kind === 'free' ? <div className="memory-body memory-copy">{entry.body || 'Текст пока не добавлен.'}</div>
        : <p>{entry.kind === 'item' ? 'Для открытия нужен PIN с наклейки на предмете.' : 'Мастер откроет воспоминание после отыгрыша сцены.'}</p>}
    </article> : <>
      <h1>Персонаж № {card.number}</h1>
      <p className="subtitle">{card.trait1} · {card.trait2}</p>
      <section aria-labelledby="memories-heading">
        <h2 id="memories-heading">Мои воспоминания</h2>
        {card.entries.length ? <ul className="memory-grid">{card.entries.map(item =>
          <li key={entryKey(item)}><a className="memory-tile" href={'#entry/' + entryKey(item)}>
            <span>{entryTitle(item)}</span><small>{availability(item)}</small>
          </a></li>)}</ul> : <p>На карте пока нет воспоминаний.</p>}
      </section>
    </>)}
  </main>;
}
