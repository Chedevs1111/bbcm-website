// The members' screens. Everything on them came from strangers' emails and forms, so it is only ever added as text, never as HTML.
import * as store from './store.js';
import { readMail } from './desk.mjs';
import { AUTOMATIC, FOLLOW, LATER, QUICK, fill, suggest } from './whatsapp.mjs';
import { MAILBOXES } from './mailboxes.mjs';
import { STATUSES, canUse, conflicts, doubleBooked, readEnquiry, slotText, toCsv, toIcs, waNumber } from './enquiries.mjs';
import { DOCUMENTS, FIELDS, applies, blocksOf, fieldsOf, filled, makeDocument, missing } from './documents.mjs';
import { SECTIONS, checks, divorceSet, rowsOf } from './divorce.mjs';
import { makePdf } from './pdf.mjs';
import { hunter, repaint } from './hunter.js';
import { reportPanes } from './report.js';

const $ = (id) => document.getElementById(id);
const BOOKED = 'Consultation booked';
const make = (tag, props = {}, ...kids) => { const el = document.createElement(tag); for (const [k, v] of Object.entries(props)) if (k.startsWith('aria-')) el.setAttribute(k, v); else el[k] = v; el.append(...kids.flat().filter(Boolean)); return el; };
const pane = (cls, ...kids) => make('section', { className: `pane ${cls}` }, ...kids);
const button = (text, onclick, main) => { const b = make('button', { type: 'button', className: main ? 'main' : '', textContent: text }); b.onclick = () => act(b, () => onclick(b)); return b; };
const field = (label, props, tag = 'input') => make('label', {}, label, make(tag, props));
const list = (items, empty) => items.length ? make('ul', { className: 'list' }, ...items.map((i) => make('li', {}, i))) : make('p', { className: 'hint', textContent: empty });
const first = (name) => name.split(' ')[0];

let s, quiet;
const view = $('view');
const say = (text) => { $('said').textContent = text; $('said').hidden = false; clearTimeout(quiet); quiet = setTimeout(() => { $('said').hidden = true; }, 7000); };
async function act(b, work) { b.disabled = true; try { await work(); } catch (e) { say(e.message); } b.disabled = false; }
async function change(method, path, body, done) { const r = await store.change(method, path, body); await refresh(); if (done) say(done); return r; }
const save = (name, blob) => { const a = make('a', { download: name, href: URL.createObjectURL(blob) }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); };
const head = (title, text, ...more) => make('div', { className: 'head' }, make('div', {}, make('h1', { textContent: title }), make('p', { textContent: text })), ...more);
const isDue = (e) => e.follow && e.follow <= s.today && !['Client', 'Closed'].includes(e.status);

// ---- WhatsApp CRM ----
const REPLIES = {
  'First reply': (n) => `Good day ${n}, this is BBM Legal. Thank you for your message. When would suit you for a call about the matter?`,
  'Confirm the time': (n, e) => `Good day ${n}, this is BBM Legal. Your consultation is confirmed for ${slotText(e.slot)}${e.how ? `, by ${e.how.toLowerCase().replace('whatsapp', 'WhatsApp')}` : ''}. Please have the names of both sides and the case number ready, if there is one.`,
  'Offer open times': (n) => `Good day ${n}, this is BBM Legal. These times are open: ${s.open.slice(0, 3).map(slotText).join('; ')}. Which suits you?`,
  'Remind about the consultation': (n, e) => `Good day ${n}, this is BBM Legal. A reminder of your consultation on ${slotText(e.slot)}. Please reply if you need to change it.`,
  'Ask for documents': (n) => `Good day ${n}, this is BBM Legal. Please send us the names of both sides, who represents each of them, the court and case number, and a short list of what is in dispute.`,
  'Follow up': (n) => `Good day ${n}, this is BBM Legal. We are following up on your enquiry. Would you still like us to help with this matter?`,
};

function card(e) {
  const use = canUse(e.safe), to = waNumber(e.phone), clash = conflicts(e, s.enquiries), full = doubleBooked(e, s.enquiries);
  const set = (key, fix = (v) => v) => (ev) => act(ev.target, () => change('PATCH', `enquiries/${e.id}`, { [key]: fix(ev.target.value) }).catch((err) => { show(); throw err; }));
  const stage = make('select', { onchange: set('status') }, ...STATUSES.map((t) => make('option', { textContent: t, selected: t === e.status })));
  const p = (text, cls = '') => text && make('p', { className: cls, textContent: text });
  const acts = make('div', { className: 'acts' });
  if (use.whatsapp && to) {
    const pick = make('select', { 'aria-label': `Message for ${e.name}` }, ...Object.keys(REPLIES).filter((r) => e.slot || !/^(Confirm|Remind)/.test(r)).map((r) => make('option', { textContent: r })));
    if (e.slot) pick.value = e.status === BOOKED ? 'Remind about the consultation' : full.length ? 'Offer open times' : 'Confirm the time';
    const go = button('Open WhatsApp', () => toWhatsApp(e.phone, REPLIES[pick.value](first(e.name), e), pick.value === 'Confirm the time' && (() => change('PATCH', `enquiries/${e.id}`, { status: BOOKED }))), true);
    acts.append(pick, go);
  }
  if (use.call && to) acts.append(make('a', { className: 'do', href: `tel:+${to}`, textContent: 'Call' }));
  if (e.email && e.safe !== 'I will contact you') acts.append(button('Email', () => compose(e.slot && e.status !== BOOKED
    ? { box: 'bookings', to: e.email, subject: 'Your consultation is confirmed', text: `${REPLIES['Confirm the time'](first(e.name), e)}\n\nBBM Legal\n083 762 7112`, then: () => change('PATCH', `enquiries/${e.id}`, { status: BOOKED }) }
    : { to: e.email, text: `Good day ${first(e.name)},\n\n\n\nBBM Legal\n083 762 7112` })));
  if (e.slot) acts.append(button('Add to calendar', () => save(`consultation-${e.slot.replace(/[ :]/g, '-')}.ics`, new Blob([toIcs(e)], { type: 'text/calendar' }))));
  acts.append(button('Delete', () => { if (confirm(`Delete ${e.name} and their WhatsApp history? Their emails stay in the mailbox.`)) return change('DELETE', `enquiries/${e.id}`, {}, 'Deleted.'); }));
  return make('article', { className: 'pane item' }, make('b', { textContent: e.name }), p([e.want, e.topic, e.progress, e.area, e.firm, e.ref, `${e.source}, ${e.received}`].filter(Boolean).join(' · ')),
    clash.length && p(`Possible conflict with ${clash.map((c) => c.name).join(', ')}. Check before replying.`, 'warn'),
    e.safe && e.safe !== 'WhatsApp or phone' && p(e.safe === 'I will contact you' ? 'Do not contact. They will contact you.' : `Contact by ${e.safe.replace('only', '').trim()} only.`, 'warn'),
    e.slot && p(`${e.status === BOOKED ? 'Booked' : 'Wants'} ${slotText(e.slot)}${e.how ? ` (${e.how})` : ''}`, 'slot'), full.length && p(`Time already booked for ${full.map((c) => c.name).join(', ')}.`, 'warn'),
    p([e.phone, e.email].filter(Boolean).join(' · ')), e.attorney && p(`Allocated to ${s.attorneys.find((a) => a.id === e.attorney)?.name ?? 'an attorney'}`), e.phone && !to && p('Check the phone number.', 'warn'), e.time && p(`Best time: ${e.time}`), p(e.note), isDue(e) && p('Follow up now.', 'warn'),
    make('label', {}, 'Stage', stage),
    make('details', {}, make('summary', { textContent: 'Change details' }), field('Consultation', { type: 'datetime-local', value: e.slot.replace(' ', 'T'), onchange: set('slot', (v) => v.replace('T', ' ')) }), field('Follow up on', { type: 'date', value: e.follow, onchange: set('follow') }), field('Email', { type: 'email', value: e.email, onchange: set('email') }), field('Law firm', { value: e.firm ?? '', maxLength: 80, onchange: set('firm') }), field('Court or area', { value: e.area ?? '', maxLength: 60, onchange: set('area') }), field('Other party', { value: e.other, maxLength: 80, onchange: set('other') }), field('Note', { value: e.note, maxLength: 300, onchange: set('note') })),
    acts);
}

let search = '';
function people() {
  const board = make('div', { id: 'board' });
  const draw = () => {
    const shown = s.enquiries.filter((e) => [e.name, e.phone, e.email, e.topic, e.ref, e.note, e.other].join(' ').toLowerCase().includes(search.toLowerCase().trim()));
    board.replaceChildren(...STATUSES.map((t) => { const here = shown.filter((e) => e.status === t).sort((a, b) => ((a.slot || a.follow || '9') < (b.slot || b.follow || '9') ? -1 : 1)); return make('section', { className: 'col' }, make('h3', { textContent: `${t} (${here.length})` }), ...here.map(card)); }));
  };
  const find = make('input', { type: 'search', placeholder: 'Search', value: search, 'aria-label': 'Search people' }); find.oninput = () => { search = find.value; draw(); };
  const fields = { name: ['Name', { required: true, maxLength: 80 }], phone: ['Phone', { type: 'tel', maxLength: 20 }], email: ['Email', { type: 'email', maxLength: 120 }], topic: ['Type of matter', { maxLength: 80 }], firm: ['Law firm', { maxLength: 80 }], area: ['Court or area', { maxLength: 60 }], other: ["Other party's name, for a conflict check", { maxLength: 80 }], slot: ['Consultation time', { type: 'datetime-local' }], how: ['Meet by', { maxLength: 40 }], follow: ['Follow up on', { type: 'date' }], note: ['Note', { maxLength: 300 }] };
  const form = make('form', { className: 'pane' });
  const safe = make('select', { name: 'safe' }, ...['WhatsApp or phone', 'WhatsApp only', 'Phone call only', 'I will contact you'].map((o) => make('option', { textContent: o })));
  form.append(make('div', { className: 'fields' }, ...Object.entries(fields).map(([name, [label, props]]) => field(label, { name, ...props })), make('label', {}, 'Safest way to reach them', safe)), make('div', { className: 'acts' }, make('button', { className: 'main', textContent: 'Add person' })));
  form.onsubmit = (e) => { e.preventDefault(); act(form.querySelector('button.main'), () => change('POST', 'enquiries', Object.fromEntries(new FormData(form)), 'Added.')); };
  draw();
  return pane('full', make('div', { className: 'bar' }, make('h2', { textContent: 'People' }), find, button('Export to Excel', () => save(`bbm-enquiries-${s.today}.csv`, new Blob([toCsv(s.enquiries)], { type: 'text/csv' })))), make('details', {}, make('summary', { textContent: 'Add a person by hand' }), form), board);
}

/** Opens WhatsApp with the text ready. The tab must open on the click itself, or the browser blocks it. */
async function toWhatsApp(phone, text, saveFirst) {
  const tab = open('', '_blank'); if (tab) tab.opener = null;
  try { if (saveFirst) await saveFirst(); } catch (err) { tab?.close(); throw err; }
  const url = `https://wa.me/${waNumber(phone)}?text=${encodeURIComponent(text)}`;
  if (tab) tab.location.href = url; else location.href = url;
}
/** Connected, the desk sends it. Otherwise WhatsApp opens with the words ready. `saved` keeps it in the history. */
const late = (e) => store.wa.on && !store.wa.open.includes(waNumber(e.phone));
async function deliver(e, text, saved) {
  if (!text.trim()) throw new Error('Write the reply first.');
  if (!store.wa.on) return toWhatsApp(e.phone, text, () => saved({ text }));
  const r = await store.call({ do: 'wa-send' }, { to: waNumber(e.phone), name: first(e.name), text, fixed: late(e) });
  await saved({ text: r.text, wa: r.id }); say(`Sent to ${e.name}.`);
}
const lateNote = (e, box) => { if (!late(e)) return null; box.value = box.defaultValue = LATER(first(e.name)); box.readOnly = true; return make('p', { className: 'hint', textContent: 'More than 24 hours passed since their last message, so WhatsApp allows only this fixed text.' }); };
const byHand = (e, box, saved) => store.wa.on ? button('Open in WhatsApp', () => toWhatsApp(e.phone, box.value, () => saved({ text: box.value }))) : null;
const copy = (get) => button('Copy', async () => { await navigator.clipboard.writeText(get()); say('Copied. Paste it into the WhatsApp Business app.'); });
const chatsWaiting = () => s.chats.filter((c) => c.direction === 'in' && c.status === 'waiting');
const followUps = () => s.enquiries.filter((e) => isDue(e) && canUse(e.safe).whatsapp && waNumber(e.phone) && (e.step ?? 0) < FOLLOW.length && !chatsWaiting().some((c) => c.person === e.id));
const unallocated = () => s.enquiries.filter((e) => /attorney|both/i.test(e.want ?? '') && !e.attorney && e.status !== 'Closed');

function whatsapp() {
  const person = (id) => s.enquiries.find((e) => e.id === id), history = (id, now) => s.chats.filter((c) => c.person === id && c !== now);
  const area = (value, label) => make('textarea', { value, 'aria-label': label, placeholder: 'Write a reply' });
  const paste = make('form', { className: 'pane a', id: 'paste' }, make('h2', { textContent: 'Paste a message' }), make('p', { className: 'hint', textContent: 'The agent reads it, adds the person to the desk and prepares the reply. A message from the website already holds the number.' }),
    make('div', { className: 'fields' }, field('WhatsApp number', { name: 'phone', type: 'tel', maxLength: 20 }), field('Name', { name: 'name', maxLength: 80 })), make('p'), field('Message', { name: 'text', required: true, maxLength: 4000 }, 'textarea'), make('div', { className: 'acts' }, make('button', { className: 'main', textContent: 'Prepare the reply' })));
  paste.onsubmit = (e) => { e.preventDefault(); act(paste.querySelector('button'), () => change('POST', 'chats', Object.fromEntries(new FormData(paste)), 'The reply is ready.')); };

  const waitingNow = chatsWaiting().sort((a, b) => b.urgent - a.urgent).map((c) => {
    const e = person(c.person), text = area(c.draft, `Reply to ${e.name}`), past = history(e.id, c), can = canUse(e.safe).whatsapp, saved = (d) => change('POST', `chats/${c.id}/send`, d);
    return make('article', { className: 'pane mail' }, make('header', {}, make('h3', { textContent: e.name }), c.urgent ? make('b', { className: 'warn', textContent: 'Urgent' }) : null, make('small', { textContent: `${c.want}, ${c.at}` })),
      make('div', { className: 'letter', textContent: c.text, tabIndex: 0 }), can ? null : make('p', { className: 'warn', textContent: 'This person asked not to be sent a WhatsApp.' }),
      make('p', { className: 'hint', textContent: c.draft ? 'Check the reply, then press send.' : 'The agent has no fixed answer for this one. Please write the reply.' }), can ? lateNote(e, text) : null, text,
      make('div', { className: 'acts' }, can ? button(store.wa.on ? 'Send' : 'Send in WhatsApp', () => deliver(e, text.value, saved), true) : null, can ? byHand(e, text, saved) : null, button('No reply needed', () => change('POST', `chats/${c.id}/close`, {}, 'Closed.'))),
      past.length ? make('details', {}, make('summary', { textContent: `Earlier messages (${past.length})` }), ...past.map((m) => make('div', { className: 'letter', textContent: `${m.direction === 'in' ? e.name : 'BBM Legal'}, ${m.at}${m.error ? `, NOT DELIVERED: ${m.error}` : ''}\n${m.text}` }))) : null);
  });

  const follow = followUps().map((e) => { const step = e.step ?? 0, text = area(`Good day ${first(e.name)}, this is BBM Legal. ${FOLLOW[step][1]}`, `Follow-up to ${e.name}`), saved = (d) => change('POST', `follow/${e.id}`, d);
    return make('div', {}, make('b', { textContent: e.name }), make('small', { textContent: `Follow-up ${step + 1} of ${FOLLOW.length}, due ${e.follow}` }), lateNote(e, text), text, make('div', { className: 'acts' }, button('Send follow-up', () => deliver(e, text.value, saved), true), byHand(e, text, saved), button('Stop', () => change('PATCH', `enquiries/${e.id}`, { follow: '' }, 'No more follow-ups for this person.')))); });

  const wanting = unallocated().map((e) => {
    const best = e.other ? suggest(e, s.attorneys, s.enquiries) : [], pick = make('select', { 'aria-label': `Attorney for ${e.name}` }, ...best.map(({ attorney: a, why, load: n }) => make('option', { value: a.id, textContent: `${a.name} (${why.length ? `fits ${why.join(' and ')}` : 'available'}, ${n} open)` })));
    const other = make('input', { value: e.other, maxLength: 80, 'aria-label': `Other party for ${e.name}` });
    const chosenOne = () => s.attorneys.find((a) => a.id === pick.value);
    return make('div', {}, make('b', { textContent: e.name }), make('small', { textContent: [e.topic, e.area, e.progress].filter(Boolean).join(', ') }),
      e.other ? null : make('div', { className: 'inline' }, make('label', {}, 'Other party, to check for conflicts', other), button('Save', () => change('PATCH', `enquiries/${e.id}`, { other: other.value }))),
      e.other && !best.length ? make('p', { className: 'hint', textContent: 'No attorney on the list is free of conflicts and available.' }) : null,
      best.length ? make('div', { className: 'acts' }, pick, button('Allocate', () => change('POST', `allocate/${e.id}`, { attorney: pick.value }, 'Allocated.'), true),
        button('Ask if available', () => { const a = chosenOne(); if (!waNumber(a.phone)) throw new Error('Add their WhatsApp number first.'); return toWhatsApp(a.phone, `Good day ${first(a.name)}, this is BBM Legal. We have a matter that may suit you: ${[e.topic, e.area, e.progress].filter(Boolean).join(', ')}. Please check these names for conflicts and tell us whether you are available: ${e.name} and ${e.other}.`); })) : null);
  });

  const form = make('form', {}, make('div', { className: 'fields' }, field('Name', { name: 'name', required: true, maxLength: 80 }), field('Law firm', { name: 'firm', maxLength: 80 }), field('WhatsApp number', { name: 'phone', type: 'tel', maxLength: 20 }), field('Types of matter, with commas', { name: 'matters', maxLength: 200 }), field('Courts or areas, with commas', { name: 'areas', maxLength: 200 }), field('Languages', { name: 'languages', maxLength: 120 }), field('Names they cannot act for or against', { name: 'conflicts', maxLength: 600 })), make('div', { className: 'acts' }, make('button', { className: 'main', textContent: 'Add attorney' })));
  form.onsubmit = (e) => { e.preventDefault(); act(form.querySelector('button'), () => change('POST', 'attorneys', Object.fromEntries(new FormData(form)), 'Attorney added.')); };
  const team = s.attorneys.map((a) => make('div', {}, make('b', { textContent: a.name }), make('small', { textContent: [a.firm, a.matters, a.areas, a.languages, `${s.enquiries.filter((e) => e.attorney === a.id && e.status !== 'Closed').length} open`].filter(Boolean).join(' · ') }),
    make('div', { className: 'acts' }, button(a.available === 'Yes' ? 'Available' : 'Not available', () => change('PATCH', `attorneys/${a.id}`, { available: a.available === 'Yes' ? 'No' : 'Yes' }, `${a.name} is now ${a.available === 'Yes' ? 'not available' : 'available'}.`)), button('Remove', () => { if (confirm(`Remove ${a.name} from the list?`)) return change('DELETE', `attorneys/${a.id}`, {}, 'Removed.'); }))));

  const texts = [...Object.entries(AUTOMATIC).map(([k, [name, text]]) => [k, name, text]), ...Object.entries(QUICK).map(([k, [name, , text]]) => [k, `${name}, shortcut /${k}`, text])].map(([key, name, text]) => {
    const box = area(s.texts[key] || text, name);
    return make('div', {}, make('b', { textContent: name }), box, make('div', { className: 'acts' }, copy(() => fill(box.value, s.open)), button('Save wording', () => change('POST', 'texts', { key, text: box.value }, 'Saved.'))));
  });
  const failed = s.chats.filter((c) => c.status === 'failed').map((c) => make('div', {}, make('b', { textContent: person(c.person)?.name ?? 'Someone' }), make('small', { textContent: `${c.at}. ${c.error}` }), make('div', { className: 'acts' }, button('Seen', () => change('POST', `failed/${c.id}`)))));
  const panes = reportPanes({ make, pane, button, say, call: store.call }), draws = async () => panes.draw(await store.call({ do: 'agents', quiet: 1 }));
  draws().catch((e) => { if (e.status !== 401) say(e.message); });
  const agent = (key, name, what) => { const i = make('input', { type: 'checkbox', checked: s.pipeline[key], onchange: () => act(i, () => change('POST', 'pipeline', { key, value: i.checked })) }); return make('label', { className: 'switch' }, make('span', {}, name, make('small', { textContent: what })), i); };
  const always = (name, what) => make('div', { className: 'switch' }, make('span', {}, name, make('small', { textContent: what })), make('span', { className: 'ok', textContent: 'Always on' }));
  const agents = pane('team', make('h2', { textContent: 'WhatsApp agents' }), always('Reader', 'Reads each message, marks danger as urgent and prepares the reply'), always('Follow-up planner', 'Reminds you after 2, 3 and 5 days, then stops'),
    agent('greet', 'Receptionist', store.wa.on ? 'Answers a first message at once with your greeting, day and night' : 'Answers a first message at once with your greeting. It starts once WhatsApp is connected'), agent('report', 'Reporter', 'Reports what was sent and received, each weekday at 18:00'));
  const stat = (n, text) => make('div', { className: 'pane tile' }, make('b', { textContent: n }), make('span', { textContent: text }));
  return [head('WhatsApp CRM', 'Everyone who wrote or booked, the replies to send, the follow-ups and the daily report.', button('WhatsApp many firms', () => go('leads')), button('Open WhatsApp Web', () => { open('https://web.whatsapp.com', '_blank', 'noopener'); })),
    make('div', { className: 'stats' }, stat(waitingNow.length, 'waiting for a reply'), stat(follow.length, 'follow-ups due'), stat(wanting.length, 'need an attorney'), stat(s.chats.filter((c) => c.direction === 'out' && c.at.startsWith(s.today)).length, 'sent today')),
    failed.length ? pane('', make('h2', { className: 'warn', textContent: 'Not delivered' }), list(failed, '')) : null,
    ...waitingNow,
    make('div', { className: 'grid' }, agents, panes.report, panes.link, paste, pane('b', make('h2', { textContent: 'Follow-ups due' }), list(follow, 'Nobody is due today.')),
      people(),
      pane('full', make('h2', { textContent: 'Allocate an attorney' }), list(wanting, 'No matter is waiting for an attorney.')),
      pane('full', make('h2', { textContent: 'Attorneys' }), list(team, 'No attorneys yet.'), make('details', {}, make('summary', { textContent: 'Add an attorney' }), form)),
      pane('full', make('h2', { textContent: 'Automatic replies' }), make('p', { className: 'hint', textContent: 'WhatsApp sends the first two by itself once they are in the free WhatsApp Business app. There, open Business tools, then Greeting message, Away message or Quick replies, and paste the text. A quick reply appears when you type its shortcut. The website assistant already answers by itself.' }), make('details', {}, make('summary', { textContent: 'Show and change the wording' }), list(texts, '')))),
  ].filter(Boolean);
}

// ---- Email CRM ----
const mail = { box: 'enquiries', folder: 'inbox', items: null, open: null, find: '' };
const base64 = (bytes) => { let t = ''; for (let i = 0; i < bytes.length; i += 32768) t += String.fromCharCode(...bytes.subarray(i, i + 32768)); return btoa(t); };
const size = (n) => (n > 1e6 ? `${(n / 1e6).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1e3))} KB`);

async function getMail() { const d = await store.call({ do: 'mail', box: mail.box, folder: mail.folder }); mail.items = d.mail; badge('email', Object.values(d.unread).reduce((a, b) => a + b, 0)); mail.unread = d.unread; }
async function openMail(id) { mail.open = await store.call({ do: 'open', box: mail.box, folder: mail.folder, id }); const row = mail.items.find((m) => m.id === id); if (row) row.seen = true; }

/** The form that writes an email. `m`: { box, to, cc, subject, text, files, reply, then }. Nothing is sent until someone presses send. */
function writer(m, close) {
  const files = m.files ??= [], shown = make('ul', { className: 'files' });
  const draw = () => shown.replaceChildren(...files.map((f, i) => make('li', {}, `${f.name} (${size(f.bytes.length)}) `, button('Remove', () => { files.splice(i, 1); draw(); }))));
  const from = make('select', { name: 'box' }, ...Object.entries(MAILBOXES).map(([k, [a]]) => make('option', { value: k, textContent: a, selected: k === (m.box ?? 'enquiries') })));
  from.disabled = Boolean(m.reply); // a reply always comes from the address that was written to
  const pick = make('input', { type: 'file', multiple: true, hidden: true });
  pick.onchange = async () => { for (const f of pick.files) files.push({ name: f.name, type: f.type, bytes: new Uint8Array(await f.arrayBuffer()) }); pick.value = ''; draw(); };
  const form = make('form', { className: 'writer' }, make('div', { className: 'fields' }, make('label', {}, 'From', from), field('To', { name: 'to', value: m.to ?? '', required: true }), field('Copy to', { name: 'cc', value: m.cc ?? '' })), field('Subject', { name: 'subject', value: m.subject ?? '', required: true, maxLength: 200 }), field('Message', { name: 'text', value: m.text ?? '', required: true, rows: 12 }, 'textarea'), shown,
    make('div', { className: 'acts' }, make('button', { className: 'main', textContent: 'Send email' }), button('Attach a file', () => pick.click()), pick, button('Cancel', close)));
  form.oninput = () => Object.assign(m, Object.fromEntries(new FormData(form))); // so nothing typed is lost when the screen is redrawn
  form.onsubmit = (e) => { e.preventDefault(); act(form.querySelector('button.main'), async () => {
    const d = { ...Object.fromEntries(new FormData(form)), box: from.value };
    const r = await store.call({ do: 'send' }, { ...d, reply: m.reply, files: files.map((f) => ({ name: f.name, type: f.type, data: base64(f.bytes) })) });
    let after = '';
    try { await m.then?.(d); } catch (err) { after = ` But the desk was not updated: ${err.message}`; }
    close();
    say(`Sent to ${d.to}.${r.kept ? '' : ' No copy could be kept in the Sent folder.'}${after}`);
  }); };
  draw();
  return form;
}
let draft = null;
/** Opens the email screen with a new message ready to check. */
function compose(m) { draft = m; mail.open = null; go('email'); }

function letter(m) {
  const box = make('article', { className: 'pane mail' }), put = (...kids) => box.append(...kids.filter(Boolean)), sent = mail.folder === 'sent';
  const known = s.enquiries.find((e) => e.email && e.email.toLowerCase() === m.email), seen = sent ? null : readMail(store.desk(), m);
  const reply = make('div');
  const write = () => reply.replaceChildren(make('h3', { textContent: 'Your reply' }), writer(m.writing, () => { m.writing = null; draw(); }));
  const answer = (text) => { m.writing = {
    box: mail.box, reply: m.id, to: m.email, subject: /^re:/i.test(m.subject) ? m.subject : `Re: ${m.subject}`, text,
    files: text ? seen.docs.map((id) => makeDocument(id, {}, s.today)) : [],
    then: async (d) => {
      m.answered = true; const row = mail.items.find((x) => x.id === m.id); if (row) row.answered = true;
      const offered = text && seen.offer && seen.offer.every((t) => d.text.includes(slotText(t))) ? seen.offer : null, book = text ? seen.book : null;
      if (offered || book) await store.change('POST', 'replied', { email: m.email, offer: offered, book });
      s = await store.load();
    },
  }; write(); };
  if (m.writing) write();
  const web = sent ? {} : readEnquiry(m.text);
  put(make('header', {}, make('h3', { textContent: m.subject || 'No subject' }), make('small', { textContent: m.at })),
    make('p', { className: 'hint', textContent: `${sent ? 'To' : 'From'} ${sent ? m.to : `${m.name ? `${m.name}, ` : ''}${m.email}`}${m.cc ? `, copy to ${m.cc}` : ''}${m.answered ? '. Answered.' : ''}` }),
    seen?.urgent && make('p', { className: 'warn', textContent: 'This may be urgent. Someone may be in danger.' }),
    seen?.intent === 'suspect' && make('p', { className: 'warn', textContent: 'Careful: this email may not be from the address it shows. Do not open its files or pay anything.' }),
    make('div', { className: 'letter', textContent: m.text || 'This email has no text.', tabIndex: 0 }));
  if (m.files.length) put(make('div', { className: 'acts' }, ...m.files.map((f, n) => make('a', { className: 'do', download: f.name, href: `api.php?${new URLSearchParams({ do: 'file', box: mail.box, folder: mail.folder, id: m.id, n })}`, textContent: `${f.name} (${size(f.size)})` }))), make('p', { className: 'hint', textContent: 'Only open files you expected.' }));
  if (!sent) put(make('div', { className: 'acts' },
    seen.draft && button(`Use the prepared reply${seen.book ? ' and book the time' : seen.docs.length ? ' with the forms' : ''}`, () => answer(seen.draft), true), button('Write a reply', () => answer('')),
    known ? make('span', { className: 'hint', textContent: `In the CRM as ${known.name}, ${known.status.toLowerCase()}.` }) : button('Add to the CRM', () => change('POST', 'enquiries', { ...web, name: web.name || m.name || m.email, email: m.email, note: web.ref ? '' : m.subject }, 'Added. You will find them under WhatsApp CRM, People.')),
    button('Mark as unread', async () => { await store.call({ do: 'unread', box: mail.box, id: m.id }, {}); mail.open = null; await getMail(); draw(); })), reply);
  return box;
}

function email() {
  const boxes = make('div', { className: 'acts' }, ...Object.entries(MAILBOXES).map(([k, [, name]]) => { const b = button(`${name}${mail.unread?.[k] ? ` (${mail.unread[k]})` : ''}`, async () => { Object.assign(mail, { box: k, open: null, items: null }); await getMail(); draw(); }); b.setAttribute('aria-pressed', mail.box === k); return b; }),
    button(mail.folder === 'sent' ? 'Show received' : 'Show sent', async () => { Object.assign(mail, { folder: mail.folder === 'sent' ? 'inbox' : 'sent', open: null, items: null }); await getMail(); draw(); }));
  const rows = make('div', { className: 'pick' });
  const fillRows = () => {
    const want = mail.find.toLowerCase().trim(), shown = (mail.items ?? []).filter((m) => [m.name, m.email, m.to, m.subject].join(' ').toLowerCase().includes(want));
    rows.replaceChildren(...shown.map((m) => { const b = button('', async () => { await openMail(m.id); draw(); }); b.append(make('span', {}, make(m.seen ? 'span' : 'b', { textContent: mail.folder === 'sent' ? m.to : m.name || m.email }), make('small', { textContent: m.subject || 'No subject' })), make('small', { textContent: `${m.answered ? 'Answered, ' : ''}${m.at.slice(5)}` })); b.setAttribute('aria-pressed', mail.open?.id === m.id); if (!m.seen) b.setAttribute('aria-label', `Unread: ${m.name || m.email}, ${m.subject}`); return b; }));
    if (!shown.length) rows.append(make('p', { className: 'hint', textContent: mail.items ? (want ? 'No email matches.' : `No ${mail.folder === 'sent' ? 'sent ' : ''}email here.`) : 'Getting the emails.' }));
  };
  const find = make('input', { type: 'search', placeholder: 'Search', value: mail.find, 'aria-label': 'Search emails' }); find.oninput = () => { mail.find = find.value; fillRows(); };
  fillRows();
  const right = draft ? pane('', make('h2', { textContent: 'New email' }), writer(draft, () => { draft = null; draw(); })) : mail.open ? letter(mail.open) : pane('', make('p', { className: 'hint', textContent: 'Choose an email to read it. A reply is prepared for you to check.' }));
  if (!mail.items) act(make('button'), async () => { await getMail(); draw(); });
  return [head('Email CRM', `The firm's mailboxes: ${Object.values(MAILBOXES).map(([a]) => a).join(', ')}.`, button('Check now', async () => { await getMail(); draw(); }), button('New email', () => { draft = {}; mail.open = null; draw(); }, true)), boxes, make('div', { className: 'grid mails' }, pane('', find, rows), make('div', { className: 'reading' }, right))];
}

// ---- Legal Document Generator ----
const doc = { one: '', given: {}, matter: '', open: new Set(['Court and case', 'Details']) }; // one: a single document, or '' for the divorce papers
/** The document on the page: the same blocks the Word file is made from. */
function paper(blocks) {
  const bold = (text) => String(text).split(/(\u0002[^\u0003]*\u0003)/).filter(Boolean).map((x) => (x[0] === '\u0002' ? make('b', { textContent: x.slice(1, -1) }) : x));
  const t = (tag, cls, text) => make(tag, { className: cls }, ...bold(text));
  return blocks.map((b) => { const [k, v] = Object.entries(b)[0];
    if (k === 'rows' || k === 'table') return make('table', { className: k }, make('tbody', {}, ...v.map((r, i) => make('tr', {}, ...r.map((c, n) => t((k === 'rows' ? n === 0 : i === 0) ? 'th' : 'td', '', c))))));
    if (k === 'pair') return make('div', { className: 'pair' }, t('b', '', v[0]), t('b', '', v[1]));
    if (k === 'brand') return make('header', {}, t('b', '', 'BBM LEGAL'), t('small', '', `083 762 7112   |   enquiries@bbm.africa   |   ${v}`));
    if (k === 'gap') return t('p', 'gap', '');
    if (k === 'two') return make('div', { className: 'two' }, ...v.map((side) => make('div', {}, ...side.map((x) => t('p', '', x)))));
    return t(k === 'h' || k === 's' ? 'h3' : k === 'big' ? 'h2' : 'p', k, k === 'li' ? `\u2610  ${v}` : v); });
}
function documents() {
  const sheet = make('div', { id: 'paper' }), left = make('p', { className: 'hint', 'aria-live': 'polite' }), notes = make('ul', { className: 'hint notes' }), jump = make('div', { className: 'acts jump' }), fields = new Map(), counts = new Map();
  const papers = () => (doc.one ? [doc.one] : divorceSet(doc.given)), asked = () => (doc.one ? [doc.one] : divorceSet({}));
  const given = () => filled(asked(), doc.given), title = (id) => DOCUMENTS.find((d) => d.id === id).title.replace(': divorce', '');
  const redraw = () => {
    const now = given(), empty = missing(papers(), now), wanted = fieldsOf(papers());
    sheet.replaceChildren(...papers().map((id) => make('article', { id: `paper-${id}`, className: DOCUMENTS.find((d) => d.id === id).group === 'Court papers' ? 'court' : '' }, ...paper(blocksOf(id, now, s.today)))));
    jump.replaceChildren(...(doc.one ? [] : papers().map((id) => button(title(id), () => document.getElementById(`paper-${id}`).scrollIntoView({ behavior: 'smooth' })))));
    for (const [k, el] of fields) el.hidden = !applies(k, now) || !wanted.includes(k);
    for (const [el, keys] of counts) { const open = keys.filter((k) => !fields.get(k).hidden && empty.includes(FIELDS[k][0])).length; el.textContent = open ? `${open} open` : 'Nothing open'; }
    left.textContent = empty.length ? `${empty.length} ${empty.length === 1 ? 'detail is' : 'details are'} still open: ${empty.join('; ')}. Open details show in [brackets].` : 'All details are filled in.';
    notes.replaceChildren(...(doc.one ? [] : checks(now, s.today)).map((x) => make('li', { textContent: x })));
  };
  /** The Word file, and a PDF of it to the documents mailbox. The same document is not sent twice in a row. */
  const file = () => {
    const now = given(), ids = papers(), key = JSON.stringify([ids, now]);
    if (doc.filed !== key) {
      const pdf = makePdf(ids, now, s.today), whose = s.matters.find((m) => m.id === doc.matter)?.name;
      doc.filed = key;
      store.call({ do: 'document' }, { title: `${pdf.title}${whose ? `: ${whose}` : ''}`, name: pdf.name, data: base64(pdf.bytes) })
        .then(() => say('A PDF copy was sent to documents@bbm.africa.'), (e) => { doc.filed = ''; alert(`The PDF copy was NOT sent to documents@bbm.africa. ${e.message} Download or print the document again to retry.`); });
    }
    return makeDocument(ids, now, s.today);
  };
  const kind = make('select', { 'aria-label': 'Document' }, make('option', { value: '', textContent: 'Divorce papers: the complete set in one file' }),
    ...[...new Set(DOCUMENTS.map((d) => d.group))].map((g) => { const o = make('optgroup', { label: g }); o.append(...DOCUMENTS.filter((d) => d.group === g).map((d) => make('option', { value: d.id, textContent: d.title }))); return o; }));
  kind.value = doc.one; kind.onchange = () => { doc.one = kind.value; draw(); };
  const typed = (k, value) => { doc.given[k] = value; doc.dirty = true; redraw(); };
  const control = (how, props) => (Array.isArray(how) ? make('select', props, ...how.map((o) => make('option', { textContent: o }))) : how === 'area' ? make('textarea', { ...props, rows: 4 }) : make('input', { ...props, type: how === 'date' ? 'date' : 'text', autocomplete: 'off' }));
  /** Children, property, debts and annexures: items added one by one, saved as text. */
  const items = (k, { list: columns, add }) => {
    const box = make('div', { className: 'items' }), rows = rowsOf(k, given()[k]), keep = () => typed(k, JSON.stringify(rows));
    const show = () => box.replaceChildren(...rows.map((row, i) => make('fieldset', {}, make('legend', { textContent: k === 'annexures' ? `Annexure ${String.fromCharCode(65 + (i % 26))}` : `${i + 1}` }), ...columns.map(([c, label, how]) => {
      const el = control(how, { name: `d-${k}-${i}-${c}` }); if (row[c]) el.value = row[c]; el.oninput = () => { row[c] = el.value; keep(); }; return make('label', {}, label, el);
    }), button('Remove', () => { rows.splice(i, 1); keep(); show(); }))), button(add, () => { rows.push(Object.fromEntries(columns.filter(([, , how]) => Array.isArray(how)).map(([c, , how]) => [c, how[0]]))); keep(); show(); box.querySelector('fieldset:last-of-type').querySelector('input,select').focus(); }));
    show(); return box;
  };
  const input = (k) => {
    const [label, how, extra] = FIELDS[k], text = `${label}${extra?.optional ? ' (if any)' : ''}`;
    if (how?.list) return make('div', { className: 'wide' }, make('b', { textContent: text }), items(k, how));
    const el = control(how, { name: `d-${k}` }); el.value = given()[k]; el.oninput = () => typed(k, el.value);
    return make('label', { className: how === 'area' ? 'wide' : '' }, text, el, extra?.hint && make('small', { textContent: extra.hint }));
  };
  const all = fieldsOf(asked()), inSection = new Set(SECTIONS.flatMap(([, keys]) => keys));
  const parts = [...SECTIONS, ['Details', all.filter((k) => !inSection.has(k))]].map(([name, keys]) => [name, keys.filter((k) => all.includes(k))]).filter(([, keys]) => keys.length).map(([name, keys], _, { length }) => {
    const count = make('small'), el = make('details', { className: 'pane part', open: length < 3 || doc.open.has(name) }, make('summary', {}, make('h2', { textContent: name }), count), make('div', { className: 'fields' }, ...keys.map((k) => { const x = input(k); fields.set(k, x); return x; })));
    counts.set(count, keys); el.ontoggle = () => { if (el.open) doc.open.add(name); else doc.open.delete(name); }; return el;
  });
  redraw();
  const name = make('input', { value: s.matters.find((m) => m.id === doc.matter)?.name ?? '', placeholder: 'For example: Nkosi and Nkosi', maxLength: 120, 'aria-label': 'Name of the matter' });
  const saved = make('select', { 'aria-label': 'Saved matters' }, make('option', { value: '', textContent: 'New matter' }), ...[...s.matters].sort((a, b) => a.name.localeCompare(b.name)).map((m) => make('option', { value: m.id, textContent: `${m.name}, saved ${m.saved}` })));
  saved.value = doc.matter;
  saved.onchange = () => { if (doc.dirty && !confirm('The details you typed were not saved. Leave them?')) { saved.value = doc.matter; return; } const m = s.matters.find((x) => x.id === saved.value); Object.assign(doc, { matter: saved.value, given: { ...m?.given }, dirty: false }); draw(); };
  const draftOnly = papers().some((id) => DOCUMENTS.find((d) => d.id === id).draft);
  return [head('Legal Document Generator', 'Fill in the details once. Every document that needs them uses them. When you download, print or email one, a PDF copy goes to documents@bbm.africa.', make('div', { className: 'acts' },
    button('Download Word file', () => { const f = file(); save(f.name, new Blob([f.bytes], { type: f.type })); }, true), button('Download PDF', () => { file(); const f = makePdf(papers(), given(), s.today); save(f.name, new Blob([f.bytes], { type: f.type })); }), button('Print', () => { file(); print(); }),
    button('Email it', () => { const f = file(); compose({ subject: `${f.title} from BBM Legal`, text: `Good day,\n\nPlease find attached: ${f.title.toLowerCase()}.\n\nBBM Legal\n083 762 7112`, files: [f] }); }))),
  make('div', { className: 'grid docs' }, make('div', {}, pane('', make('h2', { textContent: 'Document' }), kind, draftOnly && make('p', { className: 'hint', textContent: 'This is a draft. An attorney must check it before it is filed, sent or signed.' })),
    pane('', make('h2', { textContent: 'Matter' }), saved, make('div', { className: 'inline' }, name, button('Save matter', async () => { const r = await store.change('POST', doc.matter ? `matters/${doc.matter}` : 'matters', { name: name.value, given: { ...doc.given } }); Object.assign(doc, { matter: r.id, dirty: false }); await refresh(); say('Matter saved.'); })),
      doc.matter && make('div', { className: 'acts' }, button('Delete matter', async () => { if (!confirm(`Delete the saved details of ${name.value}? This cannot be undone.`)) return; await store.change('DELETE', `matters/${doc.matter}`); Object.assign(doc, { matter: '', given: {}, dirty: false }); await refresh(); say('Deleted.'); }))),
    all.length && pane('', left, notes), ...parts), make('div', {}, jump, sheet))];
}

// ---- Settings ----
function settings() {
  const set = (key, label, hint) => { const i = make('input', { value: s.settings[key], 'aria-label': label }); return make('div', {}, make('label', {}, label, i), make('small', { textContent: hint }), make('div', { className: 'acts' }, button('Save', () => change('POST', 'settings', { key, value: i.value }, 'Saved.')))); };
  const form = make('form', { className: 'pane' }, make('h2', { textContent: 'Password' }), make('p', { className: 'hint', textContent: 'All members use the same password. Changing it signs everyone else out. Use 12 characters or more.' }), field('Current password', { type: 'password', name: 'now', required: true, autocomplete: 'current-password' }), field('New password', { type: 'password', name: 'next', required: true, minLength: 12, maxLength: 72, autocomplete: 'new-password' }), make('div', { className: 'acts' }, make('button', { className: 'main', textContent: 'Change password' })));
  form.onsubmit = (e) => { e.preventDefault(); act(form.querySelector('button'), async () => { await store.call({ do: 'password' }, Object.fromEntries(new FormData(form))); form.reset(); $('weak').hidden = true; say('The password was changed. Tell the other members.'); }); };
  const phones = pane('', make('h2', { textContent: 'Phone widget' })), name = make('input', { maxLength: 40, placeholder: 'For example: My iPhone', 'aria-label': 'Name of the phone' });
  const drawPhones = async (key) => {
    const all = (await store.call({ do: 'phones' })).phones;
    phones.replaceChildren(make('h2', { textContent: 'Phone widget' }), make('p', { className: 'hint' }, 'Shows new emails, WhatsApp requests and the next consultation on an iPhone. Names and subjects are visible to anyone who sees the phone. ', make('a', { href: 'show.php/phone-widget.html', textContent: 'How to add it' })),
      ...(key ? [make('div', {}, make('p', { className: 'ok', textContent: 'Copy this key into the widget now. It is shown only once.' }), make('input', { value: key, readOnly: true, 'aria-label': 'Key for the widget' }), make('div', { className: 'acts' }, button('Copy the key', async () => { await navigator.clipboard.writeText(key); say('Copied.'); }, true)))] : []),
      list(all.map((p) => make('div', {}, p.name, make('small', { textContent: `Added ${p.made}. ${p.used ? `Last used ${p.used}.` : 'Not used yet.'}` }), make('div', { className: 'acts' }, button('Cancel this phone', async () => { if (!confirm(`Cancel ${p.name}? Its widget stops working.`)) return; await store.call({ do: 'phones' }, { cancel: p.id }); await drawPhones(); })))), 'No phone is connected.'),
      make('label', {}, 'Add a phone', name), make('div', { className: 'acts' }, button('Make a key', async () => { const made = (await store.call({ do: 'phones' }, { name: name.value })).key; name.value = ''; await drawPhones(made); })));
  };
  drawPhones().catch((e) => phones.append(make('p', { className: 'warn', textContent: e.message })));
  return [head('Settings', 'Password, consultation times, phone widget and a backup.'), make('div', { className: 'grid' }, form, phones, pane('', make('h2', { textContent: 'Consultations' }), list([set('times', 'Times offered', 'With commas, for example 09:00, 11:00, 14:00. The booking page on the website has its own list.'), set('closed', 'Closed days', 'With commas, for example 2026-12-24.')], '')),
    pane('', make('h2', { textContent: 'Backup' }), make('p', { className: 'hint', textContent: 'The server keeps a copy of each of the last 30 days you worked. This saves one on your own computer. It holds client details, so keep it somewhere safe.' }), button('Download a backup', () => save(`bbm-desk-${s.today}.json`, new Blob([JSON.stringify(store.desk(), null, 1)], { type: 'application/json' })))),
    pane('', make('h2', { textContent: 'What was done' }), list(s.log.map((l) => make('div', {}, l.what, make('small', { textContent: `${l.who}, ${l.at}` }))), 'Nothing yet.')))];
}

// ---- BBM Leads Hunter ----
/** A long job goes on while another tab is open, so it must not redraw that tab. The hunter paints its own parts. */
const leads = () => hunter({ make, pane, button, head, say, toWhatsApp, call: store.call, get: () => s, go: () => { if (tab === 'leads') draw(); }, reload: async () => { s = await store.load(); badges(); },
  change: async (method, path, body) => { const r = await store.change(method, path, body); s = store.seen(); return r; } });

// ---- Screens ----
const TABS = { whatsapp, email, documents, leads, settings };
let tab = TABS[location.hash.slice(1)] ? location.hash.slice(1) : 'whatsapp';
const badge = (id, n) => { const i = $(`n-${id}`); i.hidden = !n; i.textContent = n; };
function draw() {
  const open = [...view.querySelectorAll('details')].map((d) => d.open), at = scrollY, same = view.dataset.tab === tab;
  view.dataset.tab = tab;
  view.replaceChildren(...TABS[tab]());
  if (same) { [...view.querySelectorAll('details')].forEach((d, i) => { d.open = Boolean(open[i]); }); scrollTo(0, at); } else scrollTo(0, 0);
  for (const a of document.querySelectorAll('#tabs a')) if (a.hash === `#${tab}`) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
}
function badges() { badge('whatsapp', chatsWaiting().length + followUps().length); badge('email', Object.values(store.unread).reduce((a, b) => a + b, 0)); mail.unread = store.unread; }
function show() { badges(); draw(); }
async function refresh() { s = await store.load(); show(); }
function go(to) { tab = to; if (location.hash.slice(1) === to) draw(); else location.hash = to; }
addEventListener('hashchange', () => { const to = location.hash.slice(1); if (s && TABS[to]) { tab = to; draw(); } });

const gate = $('gate'), wrong = $('wrong');
const signIn = () => { gate.hidden = false; $('desk').inert = true; gate.elements.password.focus(); };
store.session.ended = () => { if (s) wrong.textContent = 'You were signed out. Sign in to go on; what you typed is still here.'; signIn(); };
const page = /^[a-z-]+\.html$/.exec(new URLSearchParams(location.search).get('to'))?.[0]; // a members' page that asked for the password first
async function enter() { const before = s; s = await store.load(); if (page) return location.replace(`show.php/${page}`); gate.hidden = true; $('desk').hidden = false; $('desk').inert = false; if (before) badges(); else show(); }
gate.onsubmit = (e) => { e.preventDefault(); wrong.textContent = ''; const b = gate.querySelector('button'); b.disabled = true;
  (async () => { const { password } = gate.elements; await store.call({ do: 'login' }, { password: password.value }); $('weak').hidden = password.value.length >= 12; password.value = ''; await enter(); })().catch((err) => { wrong.textContent = err.message; }).finally(() => { b.disabled = false; }); };
$('out').onclick = async () => { await store.call({ do: 'logout' }, {}).catch(() => {}); location.reload(); };

// New website requests and emails are looked for each minute. The screen is only redrawn when nobody is typing.
setInterval(async () => {
  if (!s || !gate.hidden || document.hidden) return;
  const before = s.version;
  const fresh = await store.load(true).catch(() => null);
  if (!fresh) return;
  s = fresh; badges();
  if (s.arrived) say(s.arrived === 1 ? 'A new request came in from the website.' : `${s.arrived} new requests came in from the website.`);
  const typing = [...view.querySelectorAll('textarea,input:not([type=search])')].some((i) => i.value !== i.defaultValue) || view.contains(document.activeElement);
  if (tab === 'whatsapp' && s.version !== before && !typing) draw();
  if (tab === 'leads' && s.version !== before) repaint();
}, 60e3);

// The copy of the website on GitHub has no server, so the desk only works on the firm's own address.
if (location.hostname.endsWith('github.io')) location.replace(`https://bbm.africa/desk/${location.hash}`);
else enter().catch((e) => { if (e.status !== 401) { wrong.textContent = e.message; signIn(); } });
