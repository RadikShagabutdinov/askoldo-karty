import type { Character, Draft } from '@/entities/game';
import { PlayerCode } from '@/features/reveal-player-code';
import { partyPath } from '@/shared/navigation';
import { ActionLink, Back, Row } from '@/shared/ui';

export function DraftCharacter({ draft, person }: { draft: Draft; person: Character }) {
  const base = partyPath;
  const path = base + '/characters/' + person.id;
  const memories = draft.memories.filter(memory => memory.characterId === person.id);
  const baseMemory = memories.find(memory => memory.kind === 'free');
  const assigned = draft.members.filter(m => m.characterId === person.id);
  return <>
    <Back path={base + '/characters'}>К игрокам</Back>
    <h1>Персонаж № {person.number}</h1>
    <p className="subtitle character-quality-list">{person.qualities.map(quality => quality.name).join(' · ') || 'Черты пока не указаны'}</p>
    <ActionLink href={'#' + path + '/edit'}>Изменить карточку</ActionLink>
    <PlayerCode key={person.id + '/' + person.version} person={person} />
    <section><div className="section-head"><h2>Воспоминания</h2>
      <ActionLink href={'#' + path + '/memories/new'}>Добавить воспоминание</ActionLink></div>
      {!baseMemory && <p>Добавьте свободное воспоминание, чтобы оно было доступно игроку сразу после входа.</p>}
      <div className="rows">{memories.map(m => <Row key={m.id} path={path + '/memories/' + m.id}
        title={m.name} detail={m.kind === 'item' ? 'Предмет № ' + m.itemNumber : m.kind === 'music' ? 'Музыкальное' : m.kind === 'confirmation' ? 'По подтверждению игрока' : m.id === baseMemory?.id ? 'Свободное · базовое' : 'Свободное'} />)}
        {assigned.map(m => <Row key={m.sceneId} path={base + '/scenes/' + m.sceneId}
          title={draft.scenes.find(s => s.id === m.sceneId)!.name} detail="Сценическое" />)}
      </div>
    </section>
  </>;
}
