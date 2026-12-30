import { CharacterMemories } from '@/features/order-memories';
import { CircleCheck } from 'lucide-react';
import type { Character, Draft, EditableEntry } from '@/entities/game';
import { MemoryEditor } from '@/features/edit-live-memory';
import { PlayerCode } from '@/features/reveal-player-code';
import { MasterVideo } from '@/features/video-reply';
import { PlayerPause } from '@/features/player-pause';
import { partyPath } from '@/shared/navigation';
import { ActionLink, Back } from '@/shared/ui';

export function RunningCharacter({ draft, person, entry, refresh }: {
  draft: Draft; person: Character; entry?: EditableEntry; refresh: () => Promise<void>;
}) {
  if (entry) {
    const scene = draft.scenes.find(item => item.id === entry.id)!;
    return <MemoryEditor run={draft.run} key={entry.id} entry={entry} characterId={person.id}
      refresh={refresh} sceneVersion={scene.version} />;
  }
  const base = partyPath;
  const path = base + '/characters/' + person.id;
  return <>
    <Back path={base + '/characters'}>К игрокам</Back>
    <h1>Персонаж № {person.number}</h1>
    <p className="subtitle character-quality-list">{person.qualities.map(quality => quality.name).join(' · ') || 'Черты пока не указаны'}</p>
    {person.memoryComplete && <p className="completion-status"><CircleCheck aria-hidden="true" />Вся память открыта</p>}
    <ActionLink href={'#' + path + '/edit'}>Изменить карточку</ActionLink>
    <PlayerCode key={person.id + '/' + person.version} person={person} />
    <PlayerPause nextOpenAt={person.nextOpenAt} serverNow={draft.serverNow} />
    {person.videoReply && <MasterVideo key={draft.run + '/' + person.id} run={draft.run} characterId={person.id} reply={person.videoReply} refresh={refresh} />}
    <CharacterMemories draft={draft} person={person} />
  </>;
}
