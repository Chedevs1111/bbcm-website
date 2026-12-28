import test from 'node:test';
import assert from 'node:assert/strict';
import { blank, handle } from '../desk/desk.mjs';
import { canWrite, fill, registryFresh, textFor } from '../desk/leads.mjs';

const now = Date.parse('2026-12-29T09:00:00+02:00');
const lead = (more) => ({ id: 'a', name: 'Firm', email: 'a@example.co.za', place: 'Durban, KwaZulu-Natal', found: 'a listing', stage: 'New', asked: '', yes: '', last: '', reply: '', ...more });
const desk = (...leads) => ({ ...blank(), leads });
const send = (st, ...ids) => handle(st, 'POST', 'queue', { items: ids.map((id) => ({ id, subject: 'S', text: 'T' })) }, now);

test('an approved email waits on its lead, and one email goes before a batch', () => {
  const st = desk(lead(), lead({ id: 'b', email: 'b@example.co.za' }), lead({ id: 'c', email: 'c@example.co.za' }));
  send(st, 'a', 'b'); send(st, 'c');
  assert.equal(st.leads[0].stage, 'New');
  assert.deepEqual([...st.leads].sort((x, y) => (x.queue.at < y.queue.at ? -1 : 1)).map((l) => l.id), ['c', 'a', 'b']);
});
test('nobody is asked twice, after a no, or without a source', () => {
  for (const more of [{ stage: 'Asked' }, { stage: 'Replied' }, { stage: 'Said no' }, { stage: 'Client' }, { email: '' }, { found: '' }]) assert.throws(() => send(desk(lead(more)), 'a'), /only write once|came from/);
  assert.throws(() => send({ ...desk(lead()), never: ['a@example.co.za'] }, 'a'), /only write once/);
});
test('a no takes a waiting email away', () => {
  const st = desk(lead()); send(st, 'a');
  handle(st, 'POST', 'leads/a/no', {}, now);
  assert.equal(st.leads[0].queue, null); assert.deepEqual(st.never, ['a@example.co.za']);
});
test('automatic emails start off, and need a registry check of the last 30 days', () => {
  const st = desk(lead());
  assert.equal(st.pipeline.ask, false); assert.equal(st.pipeline.follow, false);
  assert.throws(() => handle(st, 'POST', 'pipeline', { key: 'ask', value: true }, now), /Registry/);
  assert.throws(() => handle(st, 'POST', 'pipeline', { key: 'registry', value: '2026-11-28' }, now), /last 30 days/);
  handle(st, 'POST', 'pipeline', { key: 'registry', value: '2026-11-29' }, now);
  handle(st, 'POST', 'pipeline', { key: 'ask', value: true }, now);
  assert.equal(st.pipeline.ask, true); assert.ok(st.leadTexts.ask.text);
  assert.equal(registryFresh('2026-12-30', '2026-12-29'), false);
});
test('the message fits the lead', () => {
  assert.equal(fill('{name} in {town}', lead()), 'Firm in Durban');
  assert.deepEqual([0, 1, 2, 9].map((step) => textFor(lead({ stage: 'Said yes', step }))), ['yes', 'yes2', 'yes3', 'yes3']);
  assert.equal(canWrite(lead({ stage: 'Asked' })), false);
});
