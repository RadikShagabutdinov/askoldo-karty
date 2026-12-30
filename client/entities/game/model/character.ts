export type Quality = { name: string; source: 'base'; slot: 1 | 2 }
  | { name: string; source: 'scene'; sceneId: string };

export type AssociationLinks = { associationUrl1: string | null; associationUrl2: string | null };
export type MusicAssociations = AssociationLinks & {
  trait1: string; trait2: string; associationVersion: number; characterVersion: number;
};

export type Character = AssociationLinks & { id: string; number: string; qualities: Quality[]; hasCode: boolean; memoryComplete: boolean; version: number;
  videoReply: { sentAt: string; viewedAt: string | null } | null;
  baseId: string | null; nextBaseId: string | null; baseFixed: boolean; nextOpenAt: string | null };

export function baseTrait(person: Character | undefined, slot: 1 | 2): string {
  return person?.qualities.find(quality => quality.source === 'base' && quality.slot === slot)?.name ?? '';
}
