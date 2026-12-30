import type { Character, Quality } from './character';
import type { EditableEntry, Memory, PlayerEntry } from './memory';

export type Party = { name: string; startedAt: string | null };
export type Scene = { id: string; name: string; position: number; version: number; openedAt: string | null };
export type Member = { characterId: string; sceneId: string; imageFile: string | null; hint: string; body: string; quality: string; version: number;
  viewedAt: string | null; available: boolean; position: number; openable: boolean };
export type VideoTask = { enabled: boolean; sceneId: string | null; title: string; body: string; locked: boolean; opened: boolean; manual: boolean; legacySceneId: string | null };
export type PlayerVideoTask = { legacySceneId: string | null; title: string; body: string; status: 'empty' | 'processing' | 'ready' | 'failed'; error: string | null };
export type Draft = Party & { serverNow: string; pauseMinutes: number; introductionLocked: boolean; run: number; completionMessage: string; openingWaitMessage: string;
  videoTask: VideoTask; people: Character[]; memories: Memory[]; scenes: Scene[]; members: Member[] };

export type CompletionMessage = { message: string; read: boolean };

export type Card = { status: 'waiting' } | {
  status: 'intro' | 'started'; run: number; number: string; qualities: Quality[]; completionNotice: CompletionMessage | null; entries: PlayerEntry[];
  videoTask: PlayerVideoTask | null; nextOpenAt: string | null; serverNow: string; openingWaitMessage: string;
};

export function characterEntries(draft: Draft, characterId: string): EditableEntry[] {
  return [
    ...draft.memories.filter(memory => memory.characterId === characterId).map(memory => ({
      ...memory, source: 'memory' as const, available: memory.available
    })),
    ...draft.members.filter(member => member.characterId === characterId).map(member => {
      const scene = draft.scenes.find(scene => scene.id === member.sceneId)!;
      return { ...member, id: scene.id, source: 'scene' as const, kind: 'scene' as const, itemNumber: null, pin: null, name: scene.name };
    })
  ].sort((a, b) => a.position - b.position);
}
