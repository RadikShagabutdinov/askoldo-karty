import { CircleCheck, Film, Video } from 'lucide-react';
import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { playerApi, uploadVideo, type PlayerVideoTask } from '@/entities/game';
import { Button, Card, Message } from '@/shared/ui';

type Preview = { file: File; url: string };

function VideoPicker({ send, busy }: { send: (file: File) => void; busy: boolean }) {
  const player = useRef<HTMLVideoElement>(null);
  const camera = useRef<HTMLInputElement>(null);
  const gallery = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [valid, setValid] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    if (preview) return () => URL.revokeObjectURL(preview.url);
  }, [preview]);

  function select(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    event.target.value = '';
    setPreview(null);
    setValid(false);
    if (!file.size || file.size > 200 * 1024 * 1024) return setError('Выберите непустой файл до 200 МиБ.');
    if (!/\.(mp4|mov|webm)$/i.test(file.name) && !['video/mp4', 'video/quicktime', 'video/webm'].includes(file.type)) {
      return setError('Выберите видео MP4, MOV или WebM.');
    }
    setError('');
    setPreview({ file, url: URL.createObjectURL(file) });
  }

  function validate(video: HTMLVideoElement) {
    if (!Number.isFinite(video.duration) || video.duration <= 0 || !video.videoWidth) {
      setError('Не удалось проверить видео. Выберите другую запись.');
    } else if (video.duration > 60) {
      setError('Видео длиннее минуты. Укоротите запись или выберите другую.');
    } else {
      setValid(true);
      setError('');
      return;
    }
    setValid(false);
  }

  return <div hidden={busy} className="video-picker">
    <p>Можно ответить коротким видео. Его увидят только мастера и вы.</p>
    <small>До 1 минуты · до 200 МиБ · MP4, MOV или WebM</small>
    {preview && <video className="reply-player" ref={player} key={preview.url} src={preview.url} controls playsInline preload="metadata"
      aria-label="Предварительный просмотр" onLoadedMetadata={event => {
        const video = event.currentTarget;
        // Some WebM recordings have no duration header. Seeking past the limit lets the browser find the end.
        if (video.duration === Infinity) video.currentTime = 61;
        else validate(video);
      }} onSeeked={event => {
        if (valid || error) return;
        const video = event.currentTarget;
        validate(video);
        if (video.currentTime) video.currentTime = 0;
      }}
      onError={() => { setValid(false); setError('Не удалось открыть видео. Выберите другую запись.'); }} />}
    {error && <Message>{error}</Message>}
    {preview && valid && <>
      <p>После отправки заменить или удалить видео нельзя.</p>
      <Button onClick={() => { player.current?.pause(); send(preview.file); }}>Отправить видео</Button>
    </>}
    <input ref={camera} hidden type="file" accept="video/*" capture="user" onChange={select} />
    <input ref={gallery} hidden type="file" accept="video/mp4,video/quicktime,video/webm,.mp4,.mov,.webm" onChange={select} />
    <Button variant={preview ? 'secondary' : 'default'} onClick={() => camera.current?.click()}>
      <Video aria-hidden="true" />{preview ? 'Записать заново' : 'Записать видео'}
    </Button>
    <Button variant="secondary" onClick={() => gallery.current?.click()}>
      <Film aria-hidden="true" />{preview ? 'Выбрать другое видео' : 'Выбрать из галереи'}
    </Button>
  </div>;
}

// Keep the transfer alive when the player returns to the map, but cancel on reset or scene closure.
export function VideoMemory({ run, task, visible, sceneHref, refresh }: {
  run: number; task: PlayerVideoTask; visible: boolean; sceneHref?: string; refresh: () => Promise<void>;
}) {
  const [playbackError, setPlaybackError] = useState(false);
  const upload = useRef<AbortController | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState('');
  useEffect(() => () => upload.current?.abort(), []);

  async function send(file: File) {
    if (upload.current) return;
    const controller = new AbortController();
    upload.current = controller;
    setProgress(0);
    setError('');
    try {
      await uploadVideo(run, file, setProgress, controller.signal);
    } catch (reason) {
      if (!controller.signal.aborted) setError((reason as Error).message);
    } finally {
      if (!controller.signal.aborted) await refresh();
      upload.current = null;
      setProgress(null);
    }
  }

  if (!visible) return null;
  const uploading = progress !== null;
  const canChoose = task.status === 'empty' || task.status === 'failed';
  return <article className="player-memory video-memory">
    <p className="memory-status" data-locked="false"><Video aria-hidden="true" />Дополнительное воспоминание</p>
    <h1 id="memory-title" tabIndex={-1}>{task.title}</h1>
    <Card className="memory-body memory-copy">{task.body}</Card>
    {sceneHref && <Button asChild variant="link"><a href={sceneHref}>Мой фрагмент сцены</a></Button>}
    {(uploading || canChoose) && <VideoPicker send={send} busy={uploading} />}
    {uploading ? <div role="status">
      <p>Загружаем видео · {progress}%</p>
      <progress aria-label="Загрузка видео" value={progress} max={100} />
    </div> : task.status === 'processing' ? <p role="status">Обрабатываем видео…</p>
      : task.status === 'ready' ? <>
        <p role="status" className="completion-status"><CircleCheck aria-hidden="true" />Видео отправлено</p>
        <video className="reply-player" controls playsInline preload="metadata" src={playerApi + '/video?run=' + run}
          aria-label="Ваш видеоответ" onError={() => setPlaybackError(true)} onLoadedMetadata={() => setPlaybackError(false)} />
        {playbackError && <Message>Не удалось загрузить видео. Откройте воспоминание ещё раз.</Message>}
      </> : (error || task.error) && <Message>{error || task.error}</Message>}
  </article>;
}
