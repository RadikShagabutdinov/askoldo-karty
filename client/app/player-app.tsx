import { useEffect, useRef, useState, type ReactNode } from 'react';
import { entryKey, loadPlayerCard, logoutPlayer } from '@/entities/game';
import { CompletionNotice } from '@/features/completion-notice';
import { PlayerLoginPage, PlayerWaitingPage } from '@/pages/player-access';
import { PlayerCardPage } from '@/pages/player-card';
import { PlayerMemoryPage } from '@/pages/player-memory';
import { useRefresh, useScreenMotion } from '@/shared/lib';
import { Back, ConnectionMessage } from '@/shared/ui';
import { GameShell } from './game-shell';

export function PlayerApp({ hash, resetRoute, renderAccess }: {
  hash: string; resetRoute: () => void; renderAccess: (content: ReactNode) => ReactNode;
}) {
  const { value: card, refresh, error, reset } = useRefresh(loadPlayerCard, true);
  const [notice, setNotice] = useState('');
  const [leaving, setLeaving] = useState(false);
  const previousEntry = useRef<string | null>(null);
  const panel = useRef<HTMLElement>(null);

  async function logout() {
    setNotice('');
    setLeaving(true);
    try {
      await logoutPlayer();
      resetRoute();
      reset(null);
    } catch (reason) {
      setNotice((reason as Error).message);
    } finally {
      setLeaving(false);
    }
  }

  const hasCard = card && card.status !== 'waiting';
  const entry = hasCard && (card.entries.find(item => '#entry/' + entryKey(item) === hash) ??
    card.entries.find(item => item.kind !== 'scene' && /^#entry\/(?:free|item|music)\//.test(hash) &&
      hash.split('/')[2] === item.id));
  const activeEntry = entry ? entryKey(entry) : null;
  const showingCard = Boolean(hasCard);
  useEffect(() => {
    if (!showingCard || !hash.startsWith('#entry/') || location.hash !== hash) return;
    const target = activeEntry ? '#entry/' + activeEntry : '#map';
    if (hash !== target) location.replace(target);
  }, [activeEntry, hash, showingCard]);
  useScreenMotion(panel, showingCard ? activeEntry ?? 'map' : null, entry ? 'memory' : 'return');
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

  return <GameShell logout={logout} leaving={leaving} map={showingCard && !entry} compact panelRef={panel}
    back={entry && <Back path="map">К карте</Back>}
    notification={card.status === 'started' && card.completionNotice &&
      <CompletionNotice key={card.run + '/' + card.number} run={card.run} notice={card.completionNotice} refresh={refresh} />}>
    {(error || notice) && <ConnectionMessage message={notice || error} retry={notice ? logout : refresh} />}
    {card?.status === 'waiting' && <PlayerWaitingPage />}
    {card.status !== 'waiting' && (entry
      ? <PlayerMemoryPage key={card.run} run={card.run} entry={entry} introduction={card.status === 'intro'} refresh={refresh} />
      : <PlayerCardPage card={card} />)}
  </GameShell>;
}
