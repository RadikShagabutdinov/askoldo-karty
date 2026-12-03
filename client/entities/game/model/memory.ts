export type Memory = { id: string; characterId: string; kind: 'item' | 'free'; name: string; hint: string;
  body: string; itemNumber: string | null; openedAt: string | null; version: number };

export type PlayerEntry = {
  id: string; kind: 'free' | 'item' | 'scene'; name: string; hint: string;
  itemNumber: string | null; body?: string;
};

export function entryKey(entry: PlayerEntry) { return entry.kind + '/' + entry.id; }
export function entryTitle(entry: PlayerEntry) { return entry.kind === 'item' ? 'Предмет № ' + entry.itemNumber : entry.name; }

export type EditableEntry = {
  id: string; source: 'memory' | 'scene'; name: string; hint: string; body: string; version: number; available: boolean;
};
