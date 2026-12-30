import { useEffect, useState } from 'react';
import { masterPartyApi, masterRequest, type Character } from '@/entities/game';
import { Message } from '@/shared/ui';

export function MasterVideo({ run, characterId, reply, refresh }: {
  run: number; characterId: string; reply: NonNullable<Character['videoReply']>; refresh: () => Promise<void>;
}) {
  const path = masterPartyApi + '/characters/' + characterId + '/video';
  const [played, setPlayed] = useState(false);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!played || reply.viewedAt) return;
    let stopped = false;
    let timer: number;
    async function markViewed() {
      try {
        await masterRequest(path + '/view', { run });
        void refresh();
      } catch {
        if (!stopped) timer = window.setTimeout(markViewed, 5000);
      }
    }
    void markViewed();
    return () => { stopped = true; window.clearTimeout(timer); };
  }, [played, reply.viewedAt, path, run, refresh]);
  return <section className="video-response">
    <h2>Видеоответ</h2>
    <small>Получено <time dateTime={reply.sentAt}>{new Date(reply.sentAt).toLocaleString('ru-RU', {
      day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit'
    })}</time></small>
    <video className="reply-player" controls playsInline preload="metadata" src={path + '?run=' + run}
      onPlaying={() => setPlayed(true)} onError={() => setFailed(true)} onLoadedMetadata={() => setFailed(false)} />
    {failed && <Message>Не удалось загрузить видео. Откройте карточку ещё раз.</Message>}
  </section>;
}
