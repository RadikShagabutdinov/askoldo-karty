import { useState } from 'react';
import { MemoryProgress, masterPartyApi, masterRequest, type EditableEntry } from '@/entities/game';
import { go, partyPath } from '@/shared/navigation';
import { ActionLink, Area, Back, Message, SubmitForm } from '@/shared/ui';

export function MemoryEditor({ run, entry, characterId, refresh, scene, sceneVersion }: {
  run: number; entry: EditableEntry; characterId: string; refresh: () => Promise<void>;
  scene?: { path: string; participantNumber: string };
  sceneVersion?: number;
}) {
  const path = scene?.path ?? partyPath + '/characters/' + characterId;
  const url = masterPartyApi + '/characters/' + characterId + '/entries/' + entry.source + '/' + entry.id;
  const [original] = useState(entry);
  const [originalSceneVersion] = useState(sceneVersion);
  return <>
    <Back path={path}>{scene ? 'К сцене' : 'К персонажу'}</Back>
    <h1>{entry.name}</h1>
    <p className="subtitle memory-progress-details">
      {scene && <span>Персонаж № {scene.participantNumber}</span>}
      <MemoryProgress available={entry.available} viewedAt={entry.viewedAt} />
    </p>
    {entry.source === 'scene' && <ActionLink href={'#' + partyPath + '/scenes/' + entry.id + '/edit'}>Изменить сцену и изображения</ActionLink>}
    {(original.version !== entry.version || originalSceneVersion !== sceneVersion) && <Message role="status">
      Сцена или фрагмент изменились. Чтобы загрузить сохранённый вариант, вернитесь {scene
        ? 'к сцене и откройте фрагмент' : 'к персонажу и откройте ячейку'} снова.
    </Message>}
    <SubmitForm pendingLabel="Сохраняем…" label="Сохранить воспоминание" save={async data => {
      await masterRequest(url, { ...Object.fromEntries(data), version: original.version, run, sceneVersion: originalSceneVersion });
      await refresh();
      go(path);
    }}>
      <Area label="Подсказка" name="hint" defaultValue={original.hint} />
      <Area label="Личный текст" name="body" defaultValue={original.body} />
    </SubmitForm>
  </>;
}
