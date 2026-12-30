import { X } from 'lucide-react';
import { useLayoutEffect, useRef, useState, type FormEvent } from 'react';
import { masterPartyApi, masterRequest, type Character, type VideoTask } from '@/entities/game';
import {
  AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogTitle,
  Area, Button, CheckField, Field, Message
} from '@/shared/ui';
import { MasterVideo } from './master-video';

function VideoRoster({ run, people, refresh }: {
  run: number; people: Character[]; refresh: () => Promise<void>;
}) {
  const [selected, setSelected] = useState<string | null>(null);
  const received = people.filter(person => person.videoReply).length;
  return <section className="video-roster" aria-label="Видеоответы игроков">
    <h3>Видеоответы · {received} из {people.length}</h3>
    {people.length ? <ul>{people.map(person => {
      const reply = person.videoReply;
      const expanded = selected === person.id;
      return <li key={person.id}>
        <div className="video-roster-row">
          <div><strong>№ {person.number}</strong><small>{!reply ? 'Пока нет видео'
            : reply.viewedAt ? 'Просмотрено' : 'Видео получено'}</small></div>
          {reply && <Button variant="secondary" aria-expanded={expanded}
            aria-label={(expanded ? 'Скрыть видео игрока № ' : 'Смотреть видео игрока № ') + person.number}
            onClick={() => setSelected(expanded ? null : person.id)}>{expanded ? 'Скрыть' : 'Смотреть'}</Button>}
        </div>
        {reply && expanded && <MasterVideo run={run} characterId={person.id} reply={reply} refresh={refresh} />}
      </li>;
    })}</ul> : <p>В партии пока нет игроков.</p>}
  </section>;
}

export function VideoTaskEditor({ run, people, started, task, close, refresh, restoreFocus }: {
  run: number; people: Character[]; started: boolean; task: VideoTask;
  close: () => void; refresh: () => Promise<void>; restoreFocus: () => void;
}) {
  const title = useRef<HTMLHeadingElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const [editing, setEditing] = useState(false);
  const [enabled, setEnabled] = useState(task.enabled);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useLayoutEffect(() => {
    if (content.current) content.current.scrollTop = 0;
    title.current?.focus({ preventScroll: true });
  }, [editing]);

  async function update(path: string, settings: Record<string, unknown> = {}) {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await masterRequest(masterPartyApi + path, { run, ...settings });
      await refresh();
      setEditing(false);
    } catch (reason) {
      setError((reason as Error).message);
    } finally {
      setBusy(false);
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    void update('/video-task', {
      enabled, title: String(fields.get('title')).trim(), body: String(fields.get('body')).trim()
    });
  }

  return <AlertDialog open onOpenChange={next => { if (!next && !busy) close(); }}>
    <AlertDialogContent className="confirmation-dialog video-task-dialog" onOpenAutoFocus={event => {
      event.preventDefault();
      title.current?.focus({ preventScroll: true });
    }} onCloseAutoFocus={event => {
      event.preventDefault();
      restoreFocus();
    }} onEscapeKeyDown={event => { if (busy) event.preventDefault(); }}>
      <header className="video-task-header">
        <AlertDialogTitle ref={title} tabIndex={-1}>
          {editing ? 'Настройки воспоминания' : 'Дополнительное воспоминание'}
        </AlertDialogTitle>
        <AlertDialogCancel className="game-button" variant="ghost" size="icon" aria-label="Закрыть"
          disabled={busy}>
          <X aria-hidden="true" />
        </AlertDialogCancel>
      </header>
      <div className="video-task-content" ref={content}>
        <AlertDialogDescription className="completion-notice-copy">
          {task.opened ? 'Воспоминание доступно всем игрокам.'
            : !task.enabled ? 'Автоматическое открытие выключено.'
            : 'При открытии предпоследней сцены все игроки получат задание записать видео.'}
        </AlertDialogDescription>
        {editing ? <form className="completion-message-form" onSubmit={submit}>
          <CheckField label="Включить воспоминание" checked={enabled} disabled={busy}
            onCheckedChange={value => setEnabled(value === true)} />
          <Field label="Заголовок" name="title" required={enabled} maxLength={160} defaultValue={task.title} readOnly={busy} />
          <Area label="Текст воспоминания" name="body" required={enabled} maxLength={4000} rows={4}
            defaultValue={task.body} readOnly={busy} />
          <div className="confirmation-actions video-task-actions">
            <Button type="button" variant="secondary" disabled={busy} onClick={() => { setError(''); setEditing(false); }}>Отмена</Button>
            <Button type="submit" disabled={busy}>{busy ? 'Сохраняем…' : 'Сохранить'}</Button>
          </div>
        </form> : <>
          {task.title !== 'Дополнительное воспоминание' && <h3>{task.title}</h3>}
          <p className="video-task-copy">{task.body}</p>
          <div className="confirmation-actions">
            {started && !task.opened && <Button disabled={busy} onClick={() => update('/video-task/open')}>
              {busy ? 'Открываем…' : 'Открыть игрокам сейчас'}
            </Button>}
            <Button variant="secondary" disabled={busy} onClick={() => {
              setEnabled(task.enabled);
              setError('');
              setEditing(true);
            }}>Настроить</Button>
          </div>
          <VideoRoster run={run} people={people} refresh={refresh} />
        </>}
        {error && <Message>{error}</Message>}
      </div>
    </AlertDialogContent>
  </AlertDialog>;
}
