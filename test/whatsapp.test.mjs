import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { blank, handle, receive } from '../desk/desk.mjs';
import { canChat, chatEnding, chatFor } from '../desk/leads.mjs';
import { LATER } from '../desk/whatsapp.mjs';

const ms = Date.parse('2026-12-29T09:00:00+02:00');
const lead = (more) => ({ id: 'a', name: 'Firm', email: 'a@example.co.za', phone: '082 111 0001', place: '', found: 'a listing', stage: 'New', asked: '', yes: '', last: '', reply: '', ...more });
const cloud = (text, auto = '', phone = '+27820001111') => ({ id: 'x', at: ms / 1000, via: 'cloud', text: `Name: Thandi\nWhatsApp: ${phone}\nAuto: ${auto}\n\n${text}` });

test('a WhatsApp from the server becomes a person with a reply prepared', () => {
  const st = blank(); receive(st, cloud('How much does it cost?\n\nThanks'));
  assert.equal(st.enquiries[0].name, 'Thandi'); assert.equal(st.chats.length, 1);
  assert.equal(st.chats[0].text, 'How much does it cost?\n\nThanks'); assert.equal(st.chats[0].want, 'Fees'); assert.ok(st.chats[0].draft);
  receive(st, cloud('Hello again')); assert.equal(st.enquiries.length, 1);
  assert.deepEqual(st.chats.filter((c) => c.status === 'waiting').length, 1);
});
test('what the Receptionist answered is in the history, and the person still waits', () => {
  const st = blank(); receive(st, cloud('I am scared of him', 'safety'));
  assert.deepEqual(st.chats.map((c) => [c.direction, c.status]), [['out', 'sent'], ['in', 'waiting']]);
  assert.match(st.chats[0].text, /10111/); assert.equal(st.chats[1].urgent, true);
});
test('a reply keeps the id that Meta gave it', () => {
  const st = blank(); receive(st, cloud('Hi'));
  handle(st, 'POST', `chats/${st.chats[0].id}/send`, { text: 'Hello', wa: 'wamid.1' }, ms);
  assert.equal(st.chats[0].wa, 'wamid.1');
});
test('only cell numbers, and the server itself writes only after a yes', () => {
  assert.equal(canChat(lead()), true); assert.equal(canChat(lead({ phone: '012 345 6789' })), false); assert.equal(canChat(lead({ stage: 'Asked' })), false);
  assert.throws(() => handle({ ...blank(), leads: [lead()] }, 'POST', 'queue', { items: [{ id: 'a', via: 'whatsapp' }] }, ms), /said yes/);
  const st = { ...blank(), leads: [lead({ stage: 'Said yes', yes: '2026-12-28' })] };
  handle(st, 'POST', 'queue', { items: [{ id: 'a', via: 'whatsapp' }] }, ms); assert.equal(st.leads[0].queue.via, 'whatsapp');
  assert.equal(chatFor(st.leads[0]), 'chatYes'); assert.match(chatEnding(st.leads[0]), /STOP/); assert.match(chatEnding(lead()), /Reply NO/);
});
test('a no blocks the number as well as the email', () => {
  const st = { ...blank(), leads: [lead({ stage: 'Asked', asked: '2026-12-28' })] };
  handle(st, 'POST', 'leads/a/no', {}, ms); assert.deepEqual(st.never, ['a@example.co.za', '27821110001']);
  assert.equal(handle(st, 'POST', 'leads', { items: [{ name: 'Again', phone: '+27 82 111 0001' }] }, ms).added, 0);
});
test('the screen shows the same follow-up words that Meta approved', () => {
  assert.ok(readFileSync(new URL('../desk/whatsapp.php', import.meta.url), 'utf8').includes(LATER('{{1}}')));
});
