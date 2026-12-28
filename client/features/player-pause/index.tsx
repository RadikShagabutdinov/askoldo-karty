import { useEffect, useMemo, useState } from 'react';

function useSecondsLeft(nextOpenAt: string | null, serverNow: string) {
  const deadline = useMemo(() => nextOpenAt
    ? performance.now() + Date.parse(nextOpenAt) - Date.parse(serverNow) : 0, [nextOpenAt, serverNow]);
  const [, tick] = useState(0);
  const remaining = Math.max(0, deadline - performance.now());
  useEffect(() => {
    if (!remaining) return;
    const timer = window.setTimeout(() => tick(value => value + 1), remaining % 1000 || 1000);
    return () => window.clearTimeout(timer);
  }, [remaining]);
  return Math.ceil(remaining / 1000);
}

export function PlayerPause({ nextOpenAt, serverNow }: { nextOpenAt: string | null; serverNow: string }) {
  const seconds = useSecondsLeft(nextOpenAt, serverNow);
  if (!seconds) return null;
  return <div className="player-pause glass-surface">
    До следующего воспоминания · <strong role="timer">
      {String(Math.floor(seconds / 60)).padStart(2, '0')}:{String(seconds % 60).padStart(2, '0')}
    </strong>
  </div>;
}
