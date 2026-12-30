import { characterEntries, memoryProgress, type Draft, type Scene } from '@/entities/game';
import { MemoryEditor } from '@/features/edit-live-memory';
import { SceneOpening } from '@/features/scene-opening';
import { partyPath } from '@/shared/navigation';
import { ActionLink, Back, Row } from '@/shared/ui';
import { ParticipantQuality } from './participant-quality';

export function RunningScene({ draft, scene, participantId, refresh }: {
  draft: Draft; scene: Scene; participantId?: string; refresh: () => Promise<void>;
}) {
  const scenesPath = partyPath + '/scenes';
  const path = scenesPath + '/' + scene.id;

  if (participantId !== undefined) {
    const person = draft.people.find(person => person.id === participantId);
    const entry = person && characterEntries(draft, person.id)
      .find(item => item.source === 'scene' && item.id === scene.id);
    if (!person || !entry) return <><Back path={path}>К сцене</Back><h1>Участник не найден</h1></>;
    return <MemoryEditor run={draft.run} entry={entry} characterId={person.id} refresh={refresh}
      sceneVersion={scene.version} scene={{ path, participantNumber: person.number }} />;
  }

  const members = new Map(draft.members.filter(member => member.sceneId === scene.id).map(member => [member.characterId, member]));
  const people = draft.people.filter(person => members.has(person.id));

  return <>
    <Back path={scenesPath}>К сценам</Back>
    <h1>{scene.name}</h1>
    <p className="subtitle scene-status" role="status">{scene.openedAt ? 'Открыта' : 'Закрыта'}</p>
    {scene.openedAt && draft.introductionLocked && <p className="subtitle">Игроки смогут открыть воспоминания через 10 минут после начала партии.</p>}
    <div className="section-head">
      <SceneOpening videoTask={draft.videoTask.enabled && !draft.videoTask.manual && draft.videoTask.sceneId === scene.id} scene={scene} run={draft.run} refresh={refresh} />
      <ActionLink href={'#' + path + '/edit'}>Изменить сцену</ActionLink>
    </div>
    <section>
      <h2>Участники</h2>
      {people.length ? <div className="rows">{people.map(person => {
        const member = members.get(person.id)!;
        const progress = memoryProgress(member.available, member.viewedAt);
        const detail = scene.openedAt && !member.available ? 'Разрешено · игрок ещё не открыл' : progress.label;
        return <div className="scene-participant" key={person.id}>
          <Row title={'№ ' + person.number} path={path + '/participants/' + person.id}
            detail={!scene.openedAt && member.quality ? detail + ' · Скрыто до открытия · ' + member.quality : detail} />
          {scene.openedAt && <ParticipantQuality member={member} scene={scene} number={person.number} run={draft.run} refresh={refresh} />}
        </div>;
      })}</div> : <p>У сцены нет участников.</p>}
    </section>
  </>;
}
