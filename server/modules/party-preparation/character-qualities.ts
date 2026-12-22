type CharacterQuality = { name: string; source: 'base'; slot: 1 | 2 }
  | { name: string; source: 'scene'; sceneId: string };

export function characterQualities(person: { trait1: string; trait2: string },
  assigned: { sceneId: string; quality: string | null }[]): CharacterQuality[] {
  const qualities: CharacterQuality[] = [];
  if (person.trait1) qualities.push({ name: person.trait1, source: 'base', slot: 1 });
  if (person.trait2) qualities.push({ name: person.trait2, source: 'base', slot: 2 });
  for (const member of assigned) {
    if (member.quality) qualities.push({ name: member.quality, source: 'scene', sceneId: member.sceneId });
  }
  return qualities;
}
