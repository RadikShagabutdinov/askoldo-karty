import { useEffect, useRef, useState } from 'react';
import { entryKey, loadPlayerCard, logoutPlayer } from '../entities/game';
import { PlayerLoginPage, PlayerWaitingPage } from '../pages/player-access';
import { PlayerCardPage } from '../pages/player-card';
import { PlayerMemoryPage } from '../pages/player-memory';
import { useRefresh } from '../shared/lib';
import { Back, ConnectionMessage } from '../shared/ui';
import { GameShell } from './game-shell';

export function PlayerApp({ hash, clearHash }: {
  hash: string; clearHash: () => void;
}) {
  const { value: card, refresh, error, reset } = useRefresh(loadPlayerCard, true);
  const [notice, setNotice] = useState('');
  const [leaving, setLeaving] = useState(false);
  const previousEntry = useRef<string | null>(null);

  async function logout() {
    setNotice('');
    setLeaving(true);
    try {
      await logoutPlayer();
      clearHash();
      reset(null);
    } catch (reason) {
      setNotice((reason as Error).message);
    } finally {
      setLeaving(false);
    }
  }

  const entry = card?.status === 'started' && card.entries.find(item => '#entry/' + entryKey(item) === hash);
  const activeEntry = entry ? entryKey(entry) : null;
  const started = card?.status === 'started';
  useEffect(() => {
    if (activeEntry) document.getElementById('memory-title')?.focus({ preventScroll: true });
    else if (started && previousEntry.current) {
      (document.getElementById('memory-' + previousEntry.current) ??
        document.getElementById('character-title'))?.focus();
    }
    previousEntry.current = activeEntry;
  }, [activeEntry, started]);

  return <GameShell logout={card ? logout : undefined} leaving={leaving} map={card === null || (started && !entry)} compact
    back={entry && <Back path="map">К карте</Back>}>
    {(error || notice) && <ConnectionMessage message={notice || error} retry={notice ? logout : refresh} />}
    {card === undefined && !error && <p role="status">Открываем партию…</p>}
    {card === null && <PlayerLoginPage refresh={refresh} />}
    {card?.status === 'waiting' && <PlayerWaitingPage />}
    {card?.status === 'started' && (entry
      ? <PlayerMemoryPage key={card.run} run={card.run} entry={entry} refresh={refresh} />
      : <PlayerCardPage card={card} />)}
  </GameShell>;
}
