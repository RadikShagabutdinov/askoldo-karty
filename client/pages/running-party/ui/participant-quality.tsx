import { useState } from 'react';
import { masterPartyApi, masterRequest, type Member, type Scene } from '@/entities/game';
import { Button, Field, SubmitForm } from '@/shared/ui';

type QualityEdit = { quality: string; version: number; sceneVersion: number };

export function ParticipantQuality({ member, scene, number, run, refresh }: {
  member: Member; scene: Scene; number: string; run: number; refresh: () => Promise<void>;
}) {
  const [edit, setEdit] = useState<QualityEdit>();
  const [saved, setSaved] = useState<QualityEdit>();
  const url = `${masterPartyApi}/scenes/${scene.id}/participants/${member.characterId}/quality`;
  const current = saved && saved.sceneVersion === scene.version && saved.version > member.version ? saved : member;

  if (current.quality && !edit) return <div className="scene-participant-quality">
    <p role="status">{current.quality}</p>
    <Button variant="link" aria-label={'Изменить качество для № ' + number}
      onClick={() => setEdit({ quality: current.quality, version: current.version, sceneVersion: scene.version })}>Изменить</Button>
  </div>;

  return <SubmitForm label="Сохранить качество" pendingLabel="Сохраняем…" save={async () => {
    if (!edit) return;
    if (!current.quality && !edit.quality.trim()) throw new Error('Введите качество.');
    const result = await masterRequest<{ quality: string; version: number }>(url, { ...edit, run });
    setSaved({ ...result, sceneVersion: edit.sceneVersion });
    setEdit(undefined);
    await refresh();
  }} secondaryAction={edit && { label: 'Отменить', onClick: () => setEdit(undefined) }}>
    <Field label={(current.quality ? 'Качество для № ' : 'Новое качество для № ') + number} name="quality"
      maxLength={256} required={!current.quality} value={edit?.quality ?? ''} onChange={event => {
        setEdit({ version: edit?.version ?? current.version, sceneVersion: edit?.sceneVersion ?? scene.version,
          quality: event.target.value });
      }} />
    {current.quality && <p className="subtitle">Пустое поле при сохранении удаляет качество.</p>}
  </SubmitForm>;
}
