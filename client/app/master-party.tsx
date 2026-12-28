import { characterEntries, type Draft } from '@/entities/game';
import { MemoryOrderEditor } from '@/features/order-memories';
import { PartyMusic } from '@/pages/party-music';
import { DraftCharacter, DraftEditor } from '@/pages/party-draft';
import { PartyPlayers } from '@/pages/party-players';
import { PartyScenes } from '@/pages/party-scenes';
import { RunningCharacter, RunningScene } from '@/pages/running-party';
import { partyPath } from '@/shared/navigation';
import { Back } from '@/shared/ui';

export function partyScreenSegments(segments: string[], draft?: Draft): string[] {
  if (!draft) return segments;
  const [group, id, section] = segments;

  if (!draft.startedAt) {
    if (group === 'scenes' && draft.scenes.some(scene => scene.id === id) &&
        (!section || section === 'participants')) return [group, id, 'edit'];
    if (group === 'characters' && section === 'entries' &&
        draft.people.some(person => person.id === id)) {
      return segments[3] === 'memory' && segments[4] ? [group, id, 'memories', segments[4]] : segments.slice(0, 2);
    }
  }

  return segments;
}

export function MasterParty({ draft, segments, refresh }: {
  draft: Draft; segments: string[]; refresh: () => Promise<void>;
}) {
  const [group, id, section, entryKind, entryId] = segments;
  const person = group === 'characters' ? draft.people.find(character => character.id === id) : undefined;

  if (group === 'music') {
    const owner = draft.people.find(p => p.id === id);
    if (owner && (section === '1' || section === '2')) {
      const slot = section === '1' ? 1 : 2;
      const memory = draft.memories.find(m => m.characterId === owner.id && m.traitSlot === slot);
      return <DraftEditor draft={draft} refresh={refresh} edit={{ kind: 'memory', person: owner, memory, slot }} />;
    }
    return <PartyMusic draft={draft} refresh={refresh} />;
  }
  if (group === 'characters' && !id) return <PartyPlayers draft={draft} refresh={refresh} />;
  if (!group || group === 'scenes') {
    if (!id) return <PartyScenes draft={draft} refresh={refresh} />;
    const scene = draft.scenes.find(item => item.id === id);
    if (id === 'new' || (scene && (!draft.startedAt || section === 'edit'))) {
      return <DraftEditor draft={draft} refresh={refresh} edit={{ kind: 'scene', scene }} />;
    }
    if (draft.startedAt && scene) {
      return <RunningScene draft={draft} scene={scene} refresh={refresh}
        participantId={section === 'participants' ? entryKind ?? '' : undefined} />;
    }
    return <><Back path={partyPath + '/scenes'}>К сценам</Back><h1>Сцена не найдена</h1></>;
  }

  if (group === 'characters') {
    if (person && section === 'order') return <MemoryOrderEditor draft={draft} person={person} refresh={refresh} />;
    if (id === 'new' || (person && section === 'edit')) {
      return <DraftEditor draft={draft} refresh={refresh} edit={{ kind: 'character', person }} />;
    }
    if (person && (section === 'memories' || (section === 'entries' && entryKind === 'memory'))) {
      const memoryId = section === 'memories' ? entryKind : entryId;
      const memory = draft.memories.find(item => item.characterId === person.id && item.id === memoryId);
      if (memory || (section === 'memories' && memoryId === 'new')) {
        return <DraftEditor draft={draft} refresh={refresh} edit={{ kind: 'memory', person, memory }} />;
      }
    }
    if (draft.startedAt && person) {
      const entry = section === 'entries' && entryKind === 'scene'
        ? characterEntries(draft, person.id).find(item => item.source === 'scene' && item.id === entryId)
        : undefined;
      if (!section || entry) return <RunningCharacter draft={draft} person={person} entry={entry} refresh={refresh} />;
    }
    if (person && !section) return <DraftCharacter draft={draft} person={person} />;
  }

  return <DraftEditor draft={draft} refresh={refresh} edit={{ kind: 'missing' }} />;
}
