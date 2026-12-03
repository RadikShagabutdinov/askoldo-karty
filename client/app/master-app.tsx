import { useCallback, type ReactNode } from 'react';
import { masterParties, masterRequest, type Draft, type Party } from '../entities/game';
import { networkError, useMasterSession } from '../features/master-session';
import { MasterLoginPage } from '../pages/master-login';
import { PartyListPage } from '../pages/party-list';
import { useRefresh } from '../shared/lib';
import { Back, Button, ConnectionMessage } from '../shared/ui';
import { MasterParty } from './master-party';
import { masterRoute } from './routes';

function MasterData<T>({ url, poll = false, children }: {
  url: string;
  poll?: boolean | ((data: T) => boolean);
  children: (data: T, refresh: () => Promise<void>) => ReactNode;
}) {
  const load = useCallback(() => masterRequest<T>(url), [url]);
  const { value, error, refresh } = useRefresh(load, poll);
  return <>
    {error && <ConnectionMessage message={error} retry={refresh}>
      {!value && <Back path="/">К списку партий</Back>}
    </ConnectionMessage>}
    {value ? children(value, refresh) : !error && <p role="status">Загружаем…</p>}
  </>;
}

function Cabinet({ hash }: { hash: string }) {
  const route = masterRoute(hash);
  if (route === null) {
    return <MasterData<Party[]> key="list" url={masterParties}>
      {parties => <PartyListPage parties={parties} />}
    </MasterData>;
  }

  return <MasterData<Draft> key={hash} url={masterParties + '/' + encodeURIComponent(route.partyId)}
    poll={draft => Boolean(draft.startedAt)}>
    {(draft, refresh) => <MasterParty key={draft.run} draft={draft} segments={route.segments} refresh={refresh} />}
  </MasterData>;
}

export function MasterApp({ hash, clearHash }: { hash: string; clearHash: () => void }) {
  const session = useMasterSession(clearHash);
  return <main>
    {session.screen === 'loading' && <p role="status">Открываем кабинет…</p>}
    {session.screen === 'unavailable' && <>
      <h1>Кабинет недоступен</h1>
      <p>{networkError}</p>
      <Button onClick={session.retry}>Повторить</Button>
    </>}
    {session.screen === 'login' && <MasterLoginPage code={session.code} changeCode={session.changeCode}
      fieldError={session.fieldError} busy={session.busy} login={session.login} />}
    {session.screen === 'cabinet' && <>
      <header className="masthead"><span>{session.title}</span>
        <Button className="quiet" disabled={session.busy} onClick={session.logout}>
          {session.busy ? 'Выходим…' : 'Выйти'}
        </Button>
      </header>
      <Cabinet hash={hash} />
    </>}
    {session.notice && <p className="message" role="alert">{session.notice}</p>}
  </main>;
}
