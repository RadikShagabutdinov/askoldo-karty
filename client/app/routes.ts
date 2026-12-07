import { useCallback, useEffect, useRef, useState } from 'react';
import { partyPath } from '../shared/navigation';
import { cabinetTabs, changeTabScreen, roles } from './tab-motion';

export type Role = 'player' | 'master';

function roleForHash(hash: string): Role {
  const [group] = hash.slice(1).split('/').filter(Boolean);
  return group === 'party' || group === 'parties' ? 'master' : 'player';
}

export function useBrowserRoute() {
  const [hash, setHash] = useState(location.hash);
  const role = roleForHash(hash);

  const current = useRef(hash);
  const requested = useRef(hash);
  const navigate = useCallback((nextHash: string) => {
    if (requested.current === nextHash) return;
    requested.current = nextHash;
    const oldRole = roleForHash(current.current);
    const nextRole = roleForHash(nextHash);
    let direction = 0;
    if (oldRole !== nextRole && document.querySelector('.access-tabs')) {
      direction = roles.indexOf(nextRole) - roles.indexOf(oldRole);
    } else if (oldRole === 'master' && nextRole === 'master' && document.querySelector('.cabinet-tabs')) {
      const index = (value: string) => Math.max(0, cabinetTabs.findIndex(tab => tab === masterRoute(value).segments[0]));
      direction = index(nextHash) - index(current.current);
    }
    changeTabScreen(direction, () => {
      if (requested.current !== nextHash) return;
      current.current = nextHash;
      setHash(nextHash);
      window.scrollTo(0, 0);
    });
  }, []);

  useEffect(() => {
    const update = () => navigate(location.hash);
    window.addEventListener('hashchange', update);
    window.addEventListener('popstate', update);
    return () => {
      window.removeEventListener('hashchange', update);
      window.removeEventListener('popstate', update);
    };
  }, [navigate]);

  function selectRole(next: Role) {
    const nextHash = next === 'master' ? '#' + partyPath : '';
    if (nextHash === requested.current) return;
    history.pushState(null, '', '/' + nextHash);
    navigate(nextHash);
  }

  function resetRoute() {
    if (roleForHash(location.hash) !== role) return;
    const baseHash = role === 'master' ? '#' + partyPath : '';
    history.replaceState(null, '', '/' + baseHash);
    navigate(baseHash);
    window.scrollTo(0, 0);
  }

  return { role, hash, selectRole, resetRoute };
}

export function masterRoute(hash: string) {
  const [group, ...segments] = hash.slice(1).split('/').filter(Boolean);
  if (group === 'parties' && segments.length) {
    const [legacyId, ...legacySegments] = segments;
    return { legacyId, segments: legacySegments };
  }
  return { segments: group === 'party' ? segments : [] };
}
