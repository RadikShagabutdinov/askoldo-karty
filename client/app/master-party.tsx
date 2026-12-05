import { characterEntries, type Draft } from '../entities/game';
import { PartyMusic } from '../pages/party-music';
import { DraftCharacter, DraftEditor, DraftScenes } from '../pages/party-draft';
import { PartyPlayers } from '../pages/party-players';
import { RunningCharacter, RunningScenes } from '../pages/running-party';

export function MasterParty({ draft, segments, refresh }: {
  draft: Draft; segments: string[]; refresh: () => Promise<void>;
}) {
  const [group, id, section, entryKind, entryId] = segments;
  const person = group === 'characters' ? draft.people.find(character => character.id === id) : undefined;

  if (group === 'music') {
    const owner = draft.people.find(p => p.id === id);
    if (!draft.startedAt && owner && (section === '1' || section === '2')) {
      const slot = section === '1' ? 1 : 2;
      const memory = draft.memories.find(m => m.characterId === owner.id && m.traitSlot === slot);
      return <DraftEditor draft={draft} refresh={refresh} edit={{ kind: 'memory', person: owner, memory, slot }} />;
    }
    return <PartyMusic draft={draft} refresh={refresh} />;
  }
  if (group === 'characters' && !id) return <PartyPlayers draft={draft} />;
  if (!group || (group === 'scenes' && (!id || draft.startedAt))) {
    return draft.startedAt ? <RunningScenes draft={draft} refresh={refresh} /> : <DraftScenes draft={draft} />;
  }
  if (draft.startedAt) {
    if (!person) return <DraftEditor draft={draft} refresh={refresh} edit={{ kind: 'missing' }} />;
    const entries = characterEntries(draft, person.id);
    const entry = section === 'entries'
      ? entries.find(item => item.source === entryKind && item.id === entryId)
      : undefined;
    return <RunningCharacter run={draft.run} person={person} entries={entries} entry={entry} refresh={refresh} />;
  }

  if (group === 'scenes') {
    const scene = draft.scenes.find(item => item.id === id);
    if (scene || id === 'new') return <DraftEditor draft={draft} refresh={refresh} edit={{ kind: 'scene', scene }} />;
  }
  if (group === 'characters') {
    if (id === 'new' || (person && section === 'edit')) {
      return <DraftEditor draft={draft} refresh={refresh} edit={{ kind: 'character', person }} />;
    }
    if (person && !section) return <DraftCharacter draft={draft} person={person} />;
    if (person && section === 'memories') {
      const memory = draft.memories.find(item => item.characterId === person.id && item.id === entryKind);
      if (memory || entryKind === 'new') return <DraftEditor draft={draft} refresh={refresh} edit={{ kind: 'memory', person, memory }} />;
    }
  }

  return <DraftEditor draft={draft} refresh={refresh} edit={{ kind: 'missing' }} />;
}
