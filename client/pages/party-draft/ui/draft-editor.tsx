import type { Character, Draft, Memory, Scene } from '@/entities/game';
import { CharacterForm, MemoryForm, SceneForm } from '@/features/edit-draft';
import { partyPath } from '@/shared/navigation';
import { Back } from '@/shared/ui';

type DraftEdit =
  | { kind: 'character'; person?: Character }
  | { kind: 'memory'; person: Character; memory?: Memory; slot?: 1 | 2 }
  | { kind: 'scene'; scene?: Scene }
  | { kind: 'missing' };

export function DraftEditor({ draft, edit, refresh }: { draft: Draft; edit: DraftEdit; refresh: () => Promise<void> }) {
  switch (edit.kind) {
    case 'character': return <CharacterForm run={draft.run} started={Boolean(draft.startedAt)} person={edit.person} refresh={refresh} />;
    case 'memory': return <MemoryForm run={draft.run} started={Boolean(draft.startedAt)} person={edit.person} memory={edit.memory} slot={edit.slot} refresh={refresh} />;
    case 'scene': return <SceneForm draft={draft} scene={edit.scene} refresh={refresh} />;
    case 'missing': return <><Back path={partyPath}>К партии</Back><h1>Запись не найдена</h1></>;
  }
}
