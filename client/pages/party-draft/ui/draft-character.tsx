import type { Character, Draft } from '../../../entities/game';
import { PlayerCode } from '../../../features/reveal-player-code';
import { partyPath } from '../../../shared/navigation';
import { Back, Row } from '../../../shared/ui';

export function DraftCharacter({ draft, person }: { draft: Draft; person: Character }) {
  const base = partyPath(draft.id);
  const path = base + '/characters/' + person.id;
  const assigned = draft.members.filter(m => m.characterId === person.id);
  return <>
    <Back path={base}>К партии</Back>
    <h1>Персонаж № {person.number}</h1>
    <p className="subtitle">{[person.trait1, person.trait2].filter(Boolean).join(' · ') || 'Черты пока не указаны'}</p>
    <a className="action" href={'#' + path + '/edit'}>Изменить карточку</a>
    <PlayerCode partyId={draft.id} person={person} />
    <section><div className="section-head"><h2>Воспоминания</h2>
      <a className="action" href={'#' + path + '/memories/new'}>Добавить воспоминание</a></div>
      <div className="rows">{draft.memories.filter(m => m.characterId === person.id).map(m => <Row key={m.id} path={path + '/memories/' + m.id}
        title={m.name} detail={m.kind === 'item' ? 'Предмет № ' + m.itemNumber : m.kind === 'music' ? 'Музыкальное' : 'Свободное'} />)}
        {assigned.map(m => <Row key={m.sceneId} path={base + '/scenes/' + m.sceneId}
          title={draft.scenes.find(s => s.id === m.sceneId)!.name} detail="Сценическое" />)}
      </div>
    </section>
  </>;
}
