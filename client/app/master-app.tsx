import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { CirclePlay, Clock3, FilePenLine } from 'lucide-react';
import { Tabs } from 'radix-ui';
import { masterPartyApi, masterRequest, type Draft } from '../entities/game';
import { networkError, useMasterSession } from '../features/master-session';
import { MasterLoginPage } from '../pages/master-login';
import { useRefresh, useScreenMotion, useTabSwipe } from '../shared/lib';
import { go, partyPath } from '../shared/navigation';
import { Back, Button, ConnectionMessage, Message } from '../shared/ui';
import { GameExit } from './game-shell';
import { MasterParty } from './master-party';
import { PartyControls } from './party-controls';
import { masterRoute } from './routes';
import { cabinetTabs as tabIds, TabIndicator } from './tab-motion';

const labels = { scenes: 'Сцены', characters: 'Игроки', music: 'Музыка' };

function PartyStatus({ draft }: { draft?: Draft }) {
  const started = Boolean(draft?.startedAt);
  const waiting = Boolean(draft && draft.run > 1);
  const Icon = started ? CirclePlay : waiting ? Clock3 : FilePenLine;
  return <div className="cabinet-status" data-started={started} role="status">
    {draft && <><Icon aria-hidden="true" />
      {started ? 'Идёт игра' : waiting ? 'Ожидает старта' : 'Черновик'}</>}
  </div>;
}

function Cabinet({ route, logout, leaving, notice }: {
  route: ReturnType<typeof masterRoute>;
  logout: () => void;
  leaving: boolean;
  notice: string;
}) {
  const { segments } = route;
  const url = route.legacyId ? '/api/admin/parties/' + encodeURIComponent(route.legacyId) : masterPartyApi;
  const load = useCallback(() => masterRequest<Draft>(url), [url]);
  const { value: draft, error, refresh } = useRefresh(load, draft => Boolean(draft.startedAt));
  const [passwordChanged, setPasswordChanged] = useState(false);
  const [group, id, section] = segments;
  const draftScene = Boolean(draft && !draft.startedAt && group === 'scenes' && section === 'participants' &&
    draft.scenes.some(scene => scene.id === id));
  const screenSegments = draftScene ? segments.slice(0, 2) : segments;
  const canonicalHash = '#' + [partyPath, ...screenSegments].join('/');
  useEffect(() => {
    if (draft && (route.legacyId || draftScene) && location.hash !== canonicalHash) location.replace(canonicalHash);
  }, [draft, route.legacyId, draftScene, canonicalHash]);
  const activeTab = tabIds.find(tab => tab === segments[0]) ?? 'scenes';
  const isDetail = segments.length > 1;
  const changeTab = (tab: string) => go(partyPath + '/' + tab);
  const swipe = useTabSwipe(tabIds, activeTab, changeTab);
  const controlsTrigger = useRef<HTMLButtonElement>(null);
  const panels = {
    scenes: useRef<HTMLDivElement>(null),
    characters: useRef<HTMLDivElement>(null),
    music: useRef<HTMLDivElement>(null)
  };
  useScreenMotion(panels[activeTab], draft ? screenSegments.join('/') || 'scenes' : null, 'detail', tabIds.indexOf(activeTab));

  return <Tabs.Root className="game-shell cabinet-shell" value={activeTab}
    activationMode="manual" onValueChange={changeTab}>
    <header className="cabinet-header">
      <div className="cabinet-navigation glass-surface">
        <div className="game-toolbar">
          <PartyStatus draft={draft} />
          <div className="cabinet-toolbar-actions">
            <GameExit logout={logout} leaving={leaving} />
            {draft && !isDetail && <PartyControls key={draft.run} run={draft.run}
              started={Boolean(draft.startedAt)} tab={activeTab} refresh={refresh} trigger={controlsTrigger}
              onPasswordChanged={setPasswordChanged} />}
          </div>
        </div>
        {draft && <Tabs.List className="cabinet-tabs" aria-label="Разделы кабинета" {...swipe}>
          <TabIndicator index={tabIds.indexOf(activeTab)} />
          {tabIds.map(tab => <Tabs.Trigger key={tab} value={tab}>{labels[tab]}</Tabs.Trigger>)}
        </Tabs.List>}
      </div>
    </header>
    <main className="cabinet-main">
      {notice && <Message className="cabinet-feedback glass-surface">{notice}</Message>}
      {passwordChanged && <Message role="status" className="cabinet-feedback glass-surface">Пароль успешно изменён</Message>}
      {error && <div className="cabinet-feedback glass-surface"><ConnectionMessage message={error} retry={refresh}>
        {!draft && route.legacyId && <Back path="/">К партии</Back>}
      </ConnectionMessage></div>}
      {!draft && !error && <p role="status" className="cabinet-feedback glass-surface">Загружаем…</p>}
      {draft && tabIds.map(tab => <Tabs.Content key={tab} value={tab}
        ref={panels[tab]}
        className="cabinet-content glass-surface" {...(!isDetail && swipe)}>
        {tab === activeTab && <MasterParty key={[draft.run, ...segments].join('/')}
          draft={draft} segments={segments} refresh={refresh} />}
      </Tabs.Content>)}
    </main>
  </Tabs.Root>;
}

export function MasterApp({ hash, resetRoute, renderAccess }: {
  hash: string; resetRoute: () => void; renderAccess: (content: ReactNode) => ReactNode;
}) {
  const session = useMasterSession(resetRoute);
  if (session.screen === 'cabinet') {
    const route = masterRoute(hash);
    return <Cabinet key={route.legacyId ?? 'cabinet'} route={route} logout={session.logout}
      leaving={session.busy} notice={session.notice} />;
  }
  return renderAccess(<div className="glass-surface game-panel game-panel-compact">
    {session.screen === 'loading' && <p role="status">Открываем кабинет…</p>}
    {session.screen === 'unavailable' && <>
      <h1>Кабинет недоступен</h1>
      <p>{networkError}</p>
      <Button onClick={session.retry}>Повторить</Button>
    </>}
    {session.screen === 'login' && <MasterLoginPage code={session.code} changeCode={session.changeCode}
      fieldError={session.fieldError} busy={session.busy} login={session.login} />}
    {session.notice && <Message>{session.notice}</Message>}
  </div>);
}
