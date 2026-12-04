import { useCallback, useEffect } from 'react';
import { masterPartyApi, masterRequest, type Draft } from '../entities/game';
import { networkError, useMasterSession } from '../features/master-session';
import { MasterLoginPage } from '../pages/master-login';
import { useRefresh } from '../shared/lib';
import { partyPath } from '../shared/navigation';
import { Back, Button, ConnectionMessage, Message } from '../shared/ui';
import { GameShell } from './game-shell';
import { MasterParty } from './master-party';
import { masterRoute } from './routes';

function Cabinet({ hash }: { hash: string }) {
  const route = masterRoute(hash);
  const url = route.legacyId ? '/api/admin/parties/' + encodeURIComponent(route.legacyId) : masterPartyApi;
  const load = useCallback(() => masterRequest<Draft>(url), [url]);
  const { value: draft, error, refresh } = useRefresh(load, draft => Boolean(draft.startedAt));
  const canonicalHash = '#' + [partyPath, ...route.segments].join('/');
  useEffect(() => {
    if (draft && route.legacyId) location.replace(canonicalHash);
  }, [draft, route.legacyId, canonicalHash]);
  return <>
    {error && <ConnectionMessage message={error} retry={refresh}>
      {!draft && route.legacyId && <Back path="/">К партии</Back>}
    </ConnectionMessage>}
    {draft ? <MasterParty key={draft.run} draft={draft} segments={route.segments} refresh={refresh} />
      : !error && <p role="status">Загружаем…</p>}
  </>;
}

export function MasterApp({ hash, clearHash }: { hash: string; clearHash: () => void }) {
  const session = useMasterSession(clearHash);
  return <GameShell logout={session.screen === 'cabinet' ? session.logout : undefined}
    leaving={session.busy} compact={session.screen !== 'cabinet'}>
    {session.screen === 'loading' && <p role="status">Открываем кабинет…</p>}
    {session.screen === 'unavailable' && <>
      <h1>Кабинет недоступен</h1>
      <p>{networkError}</p>
      <Button onClick={session.retry}>Повторить</Button>
    </>}
    {session.screen === 'login' && <MasterLoginPage code={session.code} changeCode={session.changeCode}
      fieldError={session.fieldError} busy={session.busy} login={session.login} />}
    {session.screen === 'cabinet' && <Cabinet key={hash} hash={hash} />}
    {session.notice && <Message>{session.notice}</Message>}
  </GameShell>;
}
