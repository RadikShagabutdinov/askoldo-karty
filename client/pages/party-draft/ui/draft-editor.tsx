import type { Character, Draft, Memory, Scene } from '../../../entities/game';
import { CharacterForm, MemoryForm, SceneForm } from '../../../features/edit-draft';
import { partyPath } from '../../../shared/navigation';
import { Back } from '../../../shared/ui';

type DraftEdit =
  | { kind: 'character'; person?: Character }
  | { kind: 'memory'; person: Character; memory?: Memory; slot?: 1 | 2 }
  | { kind: 'scene'; scene?: Scene }
  | { kind: 'missing' };

export function DraftEditor({ draft, edit }: { draft: Draft; edit: DraftEdit }) {
  switch (edit.kind) {
    case 'character': return <CharacterForm draft={draft} person={edit.person} />;
    case 'memory': return <MemoryForm draft={draft} person={edit.person} memory={edit.memory} slot={edit.slot} />;
    case 'scene': return <SceneForm draft={draft} scene={edit.scene} />;
    case 'missing': return <><Back path={partyPath(draft.id)}>К партии</Back><h1>Запись не найдена</h1></>;
  }
}
