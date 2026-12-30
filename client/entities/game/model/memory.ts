import type { MusicAssociations } from './character';

export type Memory = { id: string; characterId: string; kind: 'item' | 'free' | 'music' | 'confirmation'; name: string; hint: string;
  traitSlot: number | null; trackUrl: string | null; audioFile: string | null; imageFile: string | null;
  position: number; openable: boolean; pin: string | null;
  body: string; confirmationPrompt: string; itemNumber: string | null; openedAt: string | null; viewedAt: string | null; version: number; available: boolean };

export type PlayerEntry = {
  musicAssociations?: MusicAssociations;
  id: string; kind: Memory['kind'] | 'scene'; name: string; hint: string;
  itemNumber: string | null; viewedAt: string | null; body?: string; image?: string; viewVersion?: number;
  openable: boolean; queued?: boolean; openVersion?: number; confirmationPrompt?: string;
};

export function entryKey(entry: PlayerEntry) { return entry.kind + '/' + entry.id; }
export function entryTitle(entry: PlayerEntry) {
  return entry.kind === 'item' && !entry.name ? 'Предмет № ' + entry.itemNumber : entry.name;
}
export function requiresConfirmation(kind: PlayerEntry['kind']) { return kind === 'music' || kind === 'confirmation'; }

export type EditableEntry = {
  kind: PlayerEntry['kind']; position: number; openable: boolean; itemNumber: string | null; pin: string | null;
  id: string; source: 'memory' | 'scene'; name: string; hint: string; body: string; version: number; available: boolean;
  viewedAt: string | null;
};
