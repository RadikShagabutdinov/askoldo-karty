import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { entryKey, entryTitle, loadPlayerCard, logoutPlayer } from '@/entities/game';
import { VideoMemory } from '@/features/video-reply';
import { CompletionNotice } from '@/features/completion-notice';
import { PlayerLoginPage, PlayerWaitingPage } from '@/pages/player-access';
import { PlayerCardPage } from '@/pages/player-card';
import { PlayerMemoryPage } from '@/pages/player-memory';
import { useRefresh, useScreenMotion } from '@/shared/lib';
import { AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogTitle, Back, ConnectionMessage } from '@/shared/ui';
import { GameShell } from './game-shell';

function useOpeningWait(nextOpenAt: string | null | undefined, serverNow: string | undefined) {
  const deadline = useMemo(() => nextOpenAt && serverNow
    ? performance.now() + Math.max(0, Date.parse(nextOpenAt) - Date.parse(serverNow)) : 0, [nextOpenAt, serverNow]);
  const [, tick] = useState(0);
  const waiting = deadline > performance.now();
  useEffect(() => {
    if (!waiting) return;
    const timer = window.setTimeout(() => tick(value => value + 1), Math.max(0, Math.ceil(deadline - performance.now())) + 1);
    return () => window.clearTimeout(timer);
  }, [deadline, waiting]);
  return waiting;
}

export function PlayerApp({ hash, resetRoute, renderAccess }: {
  hash: string; resetRoute: () => void; renderAccess: (content: ReactNode) => ReactNode;
}) {
  const { value: card, refresh, error, reset } = useRefresh(loadPlayerCard, true);
  const [notice, setNotice] = useState('');
  const [leaving, setLeaving] = useState(false);
  const [waitDialog, setWaitDialog] = useState<{ session: string; key: string; message: string } | null>(null);
  const previousSession = useRef<string | null>(null);
  const currentSession = useRef<string | null>(null);
  const previousEntry = useRef<string | null>(null);
  const panel = useRef<HTMLElement>(null);

  async function logout() {
    setNotice('');
    setLeaving(true);
    try {
      await logoutPlayer();
      setWaitDialog(null);
      resetRoute();
      reset(null);
    } catch (reason) {
      setNotice((reason as Error).message);
    } finally {
      setLeaving(false);
    }
  }

  const hasCard = card && card.status !== 'waiting';
  const session = hasCard ? card.run + '/' + card.number : null;
  currentSession.current = session;
  const waiting = useOpeningWait(hasCard ? card.nextOpenAt : null, hasCard ? card.serverNow : undefined);
  const openingLocked = Boolean(hasCard && (card.status === 'intro' || waiting));
  const requestedEntry = hasCard && (card.entries.find(item => '#entry/' + entryKey(item) === hash) ??
    card.entries.find(item => item.kind !== 'scene' && /^#entry\/(?:free|item|music|confirmation)\//.test(hash) &&
      hash.split('/')[2] === item.id));
  const blockedEntry = requestedEntry && requestedEntry.body === undefined && !requestedEntry.queued && openingLocked ? requestedEntry : null;
  const resetting = Boolean(session && previousSession.current && session !== previousSession.current);
  const entry = blockedEntry || resetting ? null : requestedEntry;
  const videoOpen = Boolean(hasCard && card.videoTask && !resetting && hash === '#entry/video');
  const activeEntry = entry ? entryKey(entry) : videoOpen ? 'video' : null;
  const legacyScene = hasCard && card.videoTask && card.entries.find(item => item.kind === 'scene' &&
    item.id === card.videoTask?.legacySceneId && item.name.trim() === card.videoTask.title.trim());
  const showingCard = Boolean(hasCard);
  const activeWait = session && waitDialog?.session === session ? waitDialog : null;
  const introItem = activeWait && card?.status === 'intro' &&
    card.entries.find(item => item.kind === 'item' && entryKey(item) === activeWait.key);
  const blockedKey = blockedEntry && entryKey(blockedEntry);
  const openingWaitMessage = hasCard ? card.openingWaitMessage : '';

  function showWait(key: string, message: string) {
    if (!session || session !== currentSession.current) return;
    if (location.hash.startsWith('#entry/') && location.hash !== '#entry/' + key) return;
    setWaitDialog({ session, key, message });
    if (location.hash.startsWith('#entry/')) location.replace('#map');
  }

  useEffect(() => {
    const prior = previousSession.current;
    previousSession.current = session;
    if (!session || (prior && prior !== session)) {
      setWaitDialog(null);
      if (session && hash.startsWith('#entry/') && location.hash === hash) location.replace('#map');
      return;
    }
    if (!hash.startsWith('#entry/') || location.hash !== hash) return;
    if (blockedKey) {
      setWaitDialog({ session, key: blockedKey, message: openingWaitMessage });
      location.replace('#map');
      return;
    }
    const target = activeEntry ? '#entry/' + activeEntry : '#map';
    if (hash !== target) location.replace(target);
  }, [activeEntry, blockedKey, hash, openingWaitMessage, session]);
  useScreenMotion(panel, showingCard ? activeEntry ?? 'map' : null, activeEntry ? 'memory' : 'return');
  useEffect(() => {
    if (activeEntry) document.getElementById('memory-title')?.focus({ preventScroll: true });
    else if (showingCard && previousEntry.current) {
      (document.getElementById('memory-' + previousEntry.current) ??
        document.getElementById('character-title'))?.focus();
    }
    previousEntry.current = activeEntry;
  }, [activeEntry, showingCard]);

  if (!card) return renderAccess(<>
    {error && <ConnectionMessage message={error} retry={refresh} />}
    {card === undefined && !error && <p role="status">Открываем партию…</p>}
    {card === null && <PlayerLoginPage refresh={refresh} />}
  </>);

  return <GameShell logout={logout} leaving={leaving} map={showingCard && !activeEntry} compact panelRef={panel}
    back={activeEntry && <Back path="map">К карте</Back>}
    notification={card.status === 'started' && card.completionNotice &&
      <CompletionNotice key={card.run + '/' + card.number} run={card.run} notice={card.completionNotice} refresh={refresh} />}>
    {(error || notice) && <ConnectionMessage message={notice || error} retry={notice ? logout : refresh} />}
    {card?.status === 'waiting' && <PlayerWaitingPage />}
    {card.status !== 'waiting' && card.videoTask && <VideoMemory key={session} run={card.run} task={card.videoTask}
      visible={videoOpen} sceneHref={legacyScene ? '#entry/' + entryKey(legacyScene) : undefined} refresh={refresh} />}
    {card.status !== 'waiting' && !videoOpen && (entry
      ? <PlayerMemoryPage key={card.run} run={card.run} entry={entry} refresh={refresh} onWait={message => showWait(entryKey(entry), message)} />
      : <PlayerCardPage card={card} legacySceneId={legacyScene ? legacyScene.id : undefined} openingLocked={openingLocked} onWait={key => showWait(key, card.openingWaitMessage)} />)}
    {activeWait && <AlertDialog open onOpenChange={next => { if (!next) setWaitDialog(null); }}>
      <AlertDialogContent className="confirmation-dialog" onCloseAutoFocus={event => {
        event.preventDefault();
        (document.getElementById('memory-' + activeWait.key) ?? document.getElementById('character-title'))?.focus({ preventScroll: true });
      }}>
      <AlertDialogTitle>{introItem ? entryTitle(introItem) : 'Воспоминание'}</AlertDialogTitle>
        <AlertDialogDescription className="completion-notice-copy">{activeWait.message}</AlertDialogDescription>
        <div className="confirmation-actions"><AlertDialogCancel className="game-button" variant="default">Понятно</AlertDialogCancel></div>
      </AlertDialogContent>
    </AlertDialog>}
  </GameShell>;
}
