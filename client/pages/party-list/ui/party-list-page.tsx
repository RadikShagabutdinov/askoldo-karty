import { useState } from 'react';
import { masterParties, masterRequest, type Party } from '../../../entities/game';
import { go, partyPath } from '../../../shared/navigation';
import { Field, Row, SubmitForm } from '../../../shared/ui';

export function PartyListPage({ parties }: { parties: Party[] }) {
  const [id] = useState(() => crypto.randomUUID());
  return <>
    <h1>Мои партии</h1>
    <section className="rows">{parties.map(p => <Row key={p.id} path={partyPath(p.id)} title={p.name} detail={p.startedAt ? 'Партия началась' : 'Черновик'} />)}
      {!parties.length && <p>У вас пока нет партий.</p>}
    </section>
    <SubmitForm pendingLabel="Сохраняем…" label="Создать партию" save={async data => {
      await masterRequest(masterParties, { id, name: data.get('name') });
      go(partyPath(id));
    }}>
      <Field label="Название новой партии" required maxLength={256} name="name" />
    </SubmitForm>
  </>;
}
