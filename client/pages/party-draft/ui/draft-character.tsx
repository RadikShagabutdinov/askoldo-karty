import { CharacterMemories } from '@/features/order-memories';
import type { Character, Draft } from '@/entities/game';
import { PlayerCode } from '@/features/reveal-player-code';
import { partyPath } from '@/shared/navigation';
import { ActionLink, Back } from '@/shared/ui';

export function DraftCharacter({ draft, person }: { draft: Draft; person: Character }) {
  const base = partyPath;
  const path = base + '/characters/' + person.id;
  return <>
    <Back path={base + '/characters'}>К игрокам</Back>
    <h1>Персонаж № {person.number}</h1>
    <p className="subtitle character-quality-list">{person.qualities.map(quality => quality.name).join(' · ') || 'Черты пока не указаны'}</p>
    <ActionLink href={'#' + path + '/edit'}>Изменить карточку</ActionLink>
    <PlayerCode key={person.id + '/' + person.version} person={person} />
    <CharacterMemories draft={draft} person={person} />
  </>;
}
