import { useCallback, useState } from 'react';
import { entryKey, loadPlayerCard, logoutPlayer } from '../entities/game';
import { PlayerLoginPage, PlayerWaitingPage } from '../pages/player-access';
import { PlayerCardPage } from '../pages/player-card';
import { PlayerMemoryPage } from '../pages/player-memory';
import { useRefresh } from '../shared/lib';
import { Button, ConnectionMessage } from '../shared/ui';

export function PlayerApp({ partyId, hash, clearHash }: {
  partyId: string; hash: string; clearHash: () => void;
}) {
  const load = useCallback(() => loadPlayerCard(partyId), [partyId]);
  const { value: card, refresh, error, reset } = useRefresh(load, true);
  const [notice, setNotice] = useState('');
  const [leaving, setLeaving] = useState(false);

  async function logout() {
    setNotice('');
    setLeaving(true);
    try {
      await logoutPlayer(partyId);
      clearHash();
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
    {(error || notice) && <ConnectionMessage message={notice || error} retry={notice ? logout : refresh} />}
    {card === undefined && !error && <p role="status">Открываем партию…</p>}
    {card === null && <PlayerLoginPage partyId={partyId} refresh={refresh} />}
    {card?.status === 'waiting' && <PlayerWaitingPage />}
    {card?.status === 'started' && (entry
      ? <PlayerMemoryPage key={card.run} run={card.run} partyId={partyId} entry={entry} refresh={refresh} />
      : <PlayerCardPage card={card} />)}
  </main>;
}
