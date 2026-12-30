import { useState } from 'react';
import { PlayerConflictError, saveMusicAssociations, type MusicAssociations } from '@/entities/game';
import { Button, Field, Message, SubmitForm } from '@/shared/ui';

export function MusicAssociationForm({ run, entryId, saved, refresh }: {
  run: number; entryId: string; saved: MusicAssociations; refresh: () => Promise<void>;
}) {
  const [draft, setDraft] = useState<MusicAssociations>();
  const [confirmed, setConfirmed] = useState<MusicAssociations>();
  const [conflict, setConflict] = useState(false);
  const values = draft ?? (confirmed && confirmed.associationVersion > saved.associationVersion ? confirmed : saved);
  const changed = values.associationVersion !== saved.associationVersion || values.characterVersion !== saved.characterVersion;

  async function save() {
    setConfirmed(undefined);
    try {
      const result = await saveMusicAssociations(run, entryId, values);
      setDraft(undefined);
      setConflict(false);
      setConfirmed(result);
      await refresh();
    } catch (error) {
      if (error instanceof PlayerConflictError) {
        setConflict(true);
        await refresh();
        return;
      }
      throw error;
    }
  }

  return <SubmitForm label="Сохранить ссылки" pendingLabel="Сохраняем…" save={save}>
    <p>Подбери для каждой черты песню, которая с ней ассоциируется. Ссылки увидят мастера.</p>
    {([1, 2] as const).map(slot => {
      const trait = saved[`trait${slot}`].trim();
      const key = `associationUrl${slot}` as const;
      return <div key={slot} className="association-field">
        <Field label={trait || 'Черта ' + slot} type="url" placeholder="https://" maxLength={2048}
          disabled={!trait} value={values[key] ?? ''} onChange={event => {
            setDraft({ ...values, [key]: event.target.value });
            setConfirmed(undefined);
          }} />
        {!trait && <small>Черта пока не указана</small>}
        {conflict && changed && <small>Сохранено: {saved[key] || 'нет ссылки'}</small>}
      </div>;
    })}
    {conflict && <Message>Ссылки или черты изменились. Проверь свой ввод перед сохранением.</Message>}
    {conflict && changed && <Button variant="secondary" onClick={() => {
      setDraft({ ...saved, associationUrl1: saved.trait1.trim() ? values.associationUrl1 : saved.associationUrl1,
        associationUrl2: saved.trait2.trim() ? values.associationUrl2 : saved.associationUrl2 });
      setConflict(false);
    }}>Оставить мой ввод</Button>}
    {confirmed && confirmed.associationVersion >= saved.associationVersion && <Message role="status">Ссылки сохранены</Message>}
  </SubmitForm>;
}
