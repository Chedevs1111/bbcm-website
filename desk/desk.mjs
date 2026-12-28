/**
 * What the desk knows and may do: people, WhatsApp messages, attorneys, wording and saved matters.
 * One object holds it all. store.js keeps that object on the server; nothing here touches the page or the network.
 */
import { addDays, clock, list, openSlots, REPLIES, understand } from './agent.mjs';
import { boxOf } from './mailboxes.mjs';
import { DOCUMENTS, FIELDS as DETAILS } from './documents.mjs';
import { STATUSES, conflicts, readEnquiry, slotText, waNumber } from './enquiries.mjs';
import { AUTOMATIC, FOLLOW, QUICK, SAFETY, barred, readWhatsApp } from './whatsapp.mjs';
import { TEXTS as LEAD_TEXTS, handleLeads, registryFresh, wording } from './leads.mjs';

const BOOKED = 'Consultation booked';
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const EMAIL = /^[^\s@<>"',;]+@[^\s@<>"',;]+\.[a-z]{2,}$/i;
const FIELDS = { ref: 24, status: 30, name: 80, phone: 20, email: 120, topic: 80, other: 80, time: 40, safe: 40, slot: 16, how: 40, follow: 10, note: 300, firm: 80, area: 60, want: 40, progress: 40 };
const ATTORNEY = { name: 80, firm: 80, phone: 20, matters: 200, areas: 200, languages: 120, conflicts: 600, available: 3 };
const trim = (v, n) => String(v ?? '').trim().slice(0, n);

export const blank = () => ({
  enquiries: [], log: [], chats: [], attorneys: [], texts: {}, offers: {}, matters: [], leads: [], leadTexts: {}, never: [],
  pipeline: { add: true, ask: false, follow: false, report: true, greet: false, registry: '' }, // the same as in pipeline.php
  settings: { times: '09:00, 11:00, 14:00', closed: '2026-12-21, 2026-12-22, 2026-12-23, 2026-12-24, 2026-12-28, 2026-12-29, 2026-12-30, 2026-12-31' },
});

const log = (st, now, who, what) => { st.log.unshift({ at: now.at, who, what: trim(what, 300) }); st.log.length = Math.min(st.log.length, 1500); };
const taken = (st) => st.enquiries.filter((e) => e.status === BOOKED && e.slot).map((e) => e.slot);
const free = (st, now) => openSlots(st.settings, taken(st), now.day);

function clean(body) {
  const d = {};
  for (const [k, n] of Object.entries(FIELDS)) if (k in body) d[k] = trim(body[k], n);
  if ('status' in d && !STATUSES.includes(d.status)) throw new Error('Unknown stage');
  if (d.slot) { d.slot = d.slot.replace('T', ' '); if (!/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/.test(d.slot)) throw new Error('Please check the consultation time'); }
  if (d.email && !EMAIL.test(d.email)) throw new Error('That is not an email address');
  if ('name' in d && !d.name) throw new Error('A name is needed');
  return d;
}

function put(st, now, e, d) {
  const next = { ...e, ...d };
  if (next.status === BOOKED && next.slot && st.enquiries.some((o) => o.id !== e.id && o.status === BOOKED && o.slot === next.slot)) throw new Error('That time is already booked for someone else');
  if (next.status === BOOKED && e.status !== BOOKED) log(st, now, 'Booking agent', `Booked ${next.name} for ${next.slot || 'a time to be set'}`);
  if (next.slot !== e.slot) next.reminded = false;
  return Object.assign(e, next);
}

function add(st, now, body, source) {
  const d = clean({ ...body, name: body.name ?? '' });
  if (d.ref && st.enquiries.some((o) => o.ref === d.ref)) throw new Error(`${d.ref} is already on the desk`);
  const e = { ...Object.fromEntries(Object.keys(FIELDS).map((k) => [k, ''])), id: crypto.randomUUID(), source, received: /^\d{4}-\d{2}-\d{2}$/.test(body.received ?? '') ? body.received : now.day, status: 'New' };
  put(st, now, e, d);
  st.enquiries.push(e);
  log(st, now, 'Desk', `Added ${e.name}`);
  return e;
}

/** A person is about to send it, so it must not say it is automatic. */
const personal = (text) => text.replace("This is an automatic reply from the firm's digital assistant. It is not legal advice. ", '');

/** Works out what an opened email wants and prepares the reply. It changes nothing: a person checks the reply and sends it. */
export function readMail(st, mail, ms = Date.now()) {
  const now = clock(ms), seen = understand(mail, st.offers[mail.email] ?? []), docs = (seen.docs ?? []).map((id) => DOCUMENTS.find((d) => d.id === id));
  const out = { intent: seen.intent, urgent: seen.urgent, docs: seen.docs ?? [], offer: null, book: null, draft: '' };
  const wanted = seen.booking ?? (seen.slot && { name: mail.name || mail.email, slot: seen.slot });
  if (seen.intent === 'suspect') return out;
  if (wanted) {
    const person = st.enquiries.find((e) => wanted.ref && e.ref === wanted.ref) ?? { ...wanted, email: mail.email, id: '' };
    const bookable = person.slot && !conflicts(person, st.enquiries).length && person.status !== BOOKED && free(st, now).includes(person.slot);
    if (bookable) out.book = { ...wanted, email: mail.email };
    out.draft = bookable ? REPLIES.confirmed(person) : REPLIES.received(person);
  } else if (docs.length) out.draft = REPLIES.documents(mail.name, docs);
  else if (seen.intent === 'wants a consultation') { out.offer = free(st, now).slice(0, 3); out.draft = REPLIES.offer(mail.name, out.offer); }
  else out.draft = (seen.intent === 'claim' || boxOf(mail.to) === 'claims' ? REPLIES.claim : REPLIES.receipt)(mail.name);
  out.draft = personal(out.draft);
  return out;
}

/** A request the website form saved: { at, via, text }. Whatever is in it, the person is never lost. */
export function receive(st, a) {
  const now = clock(a.at * 1000);
  if (a.via === 'cloud') { // whatsapp.php took it in, and may have answered with the greeting
    const [, name, phone, auto, text] = a.text.match(/^Name: (.*)\nWhatsApp: (.*)\nAuto: (.*)\n\n([\s\S]*)$/);
    const e = readChat(st, now, { name, phone, text: text || '(an empty message)' });
    if (auto) st.chats.unshift({ id: crypto.randomUUID(), person: e.id, at: now.at, direction: 'out', text: auto === 'safety' ? SAFETY : st.texts.greeting || AUTOMATIC.greeting[1], status: 'sent' });
    return;
  }
  const web = readEnquiry(a.text);
  if (web.ref && st.enquiries.some((e) => e.ref === web.ref)) return;
  try {
    // Sent by WhatsApp, so a reply is waiting there too. An email arrives in the mailbox by itself.
    if (a.via === 'whatsapp' && waNumber(web.phone)) readChat(st, now, { text: a.text }, 'website');
    else add(st, now, web, 'website');
  } catch { add(st, now, { name: web.name || 'No name', phone: web.phone, safe: web.safe, note: a.text }, 'website'); }
}

/** A WhatsApp someone pasted in: finds or adds the person, and prepares the reply. */
function readChat(st, now, body, source = 'WhatsApp') {
  const text = trim(body.text, 4000), web = readEnquiry(text), number = waNumber(body.phone || web.phone);
  if (!text) throw new Error('Paste the message first');
  if (!number) throw new Error('Type the WhatsApp number it came from');
  const e = st.enquiries.find((x) => (web.ref && x.ref === web.ref) || waNumber(x.phone) === number)
    ?? add(st, now, { ...web, phone: body.phone || web.phone, name: trim(body.name, 80) || web.name || `WhatsApp ${number.slice(-4)}` }, source);
  // The same person can send a second matter from the website: fill only what is still empty.
  for (const k of Object.keys(FIELDS)) if (web[k] && !e[k]) e[k] = trim(web[k], FIELDS[k]);
  const seen = web.ref ? { want: web.want || (web.slot ? 'Book a call' : 'Website enquiry'), urgent: readWhatsApp(text, []).urgent, reply: `Thank you. We have your details${web.slot ? ` and your request for ${slotText(web.slot)}` : ''}. We will check for conflicts and reply about the next step.${web.ref ? ` Your reference is ${web.ref}.` : ''}` } : readWhatsApp(text, free(st, now), st.texts);
  if (!e.want) e.want = { [QUICK.attorney[0]]: 'An attorney allocated', [QUICK.refer[0]]: 'Mediation' }[seen.want] ?? '';
  for (const c of st.chats) if (c.person === e.id && c.status === 'waiting') c.status = 'answered';
  st.chats.unshift({ id: crypto.randomUUID(), person: e.id, at: now.at, direction: 'in', text, want: seen.want, urgent: seen.urgent, status: 'waiting', draft: seen.reply });
  log(st, now, 'WhatsApp agent', `Read a message from ${e.name}: ${seen.want}`);
  return e;
}

/** Someone pressed send: keep it in the history and plan the next follow-up. */
function sent(st, now, e, { text, wa = '' }, step) {
  if (!trim(text, 4000)) throw new Error('Write the reply first');
  st.chats.unshift({ id: crypto.randomUUID(), person: e.id, at: now.at, direction: 'out', text: trim(text, 4000), status: 'sent', wa: trim(wa, 200) });
  if (e.status === 'New') e.status = 'Contacted';
  e.step = step;
  if (!['Client', 'Closed', BOOKED].includes(e.status) && e.safe !== 'I will contact you') e.follow = FOLLOW[step] ? addDays(now.day, FOLLOW[step][0]) : '';
  log(st, now, 'WhatsApp agent', `${step ? `Follow-up ${step}` : 'Reply'} sent to ${e.name}`);
}

export function handle(st, method, path, body = {}, ms = Date.now()) {
  const now = clock(ms), [what, id, action] = path.split('/'), route = `${method} ${what}`;
  const find = (all) => all.find((x) => x.id === id) ?? (() => { throw new Error('That is no longer here'); })();
  if (route === 'GET state') return { ...structuredClone(st), today: now.day, open: free(st, now).slice(0, 60), log: st.log.slice(0, 40) };
  if (route === 'POST enquiries') return { id: add(st, now, body, 'desk').id };
  if (route === 'PATCH enquiries') { put(st, now, find(st.enquiries), clean(body)); return {}; }
  if (route === 'DELETE enquiries') { const gone = find(st.enquiries); st.chats = st.chats.filter((c) => c.person !== gone.id); st.enquiries = st.enquiries.filter((e) => e !== gone); delete st.offers[gone.email]; st.log = st.log.filter((l) => !l.what.includes(gone.name)); return {}; }
  if (route === 'POST chats' && !id) return { id: readChat(st, now, body).id };
  if (route === 'POST chats') {
    const c = find(st.chats), e = st.enquiries.find((x) => x.id === c.person);
    if (c.status !== 'waiting') throw new Error('This message was already dealt with');
    if (action === 'send') sent(st, now, e, body, 0);
    c.status = action === 'send' ? 'answered' : 'closed';
    return {};
  }
  if (route === 'POST failed') { find(st.chats).status = 'undelivered'; return {}; }
  if (route === 'POST follow') { const e = find(st.enquiries), step = (e.step ?? 0) + 1; if (step > FOLLOW.length) throw new Error('All follow-ups were sent'); sent(st, now, e, body, step); return {}; }
  if (route === 'POST texts') { if (!(body.key in AUTOMATIC) && !(body.key in QUICK)) throw new Error('Unknown reply'); st.texts[body.key] = trim(body.text, 2000); return {}; }
  if (route === 'POST attorneys' || route === 'PATCH attorneys') {
    const d = Object.fromEntries(Object.entries(ATTORNEY).filter(([k]) => k in body).map(([k, n]) => [k, trim(body[k], n)]));
    if ('name' in d && !d.name) throw new Error('A name is needed');
    if (id) Object.assign(find(st.attorneys), d); else st.attorneys.push({ ...Object.fromEntries(Object.keys(ATTORNEY).map((k) => [k, ''])), available: 'Yes', ...d, id: crypto.randomUUID() });
    return {};
  }
  if (route === 'DELETE attorneys') { const a = find(st.attorneys); if (st.enquiries.some((e) => e.attorney === a.id && e.status !== 'Closed')) throw new Error(`${a.name} still has a matter. Allocate it to someone else first.`); st.attorneys = st.attorneys.filter((x) => x !== a); return {}; }
  if (route === 'POST allocate') {
    const e = find(st.enquiries);
    if (!body.attorney) { e.attorney = ''; return {}; }
    const a = st.attorneys.find((x) => x.id === body.attorney);
    if (!a) throw new Error('That attorney is no longer here');
    if (!e.other) throw new Error("Add the other party's name first, so that names can be checked for conflicts");
    const why = barred(a, e, st.enquiries);
    if (why) throw new Error(`${a.name} ${why}`);
    e.attorney = a.id; log(st, now, 'Allocation', `Allocated ${a.name} to ${e.name}`);
    return {};
  }
  if (route === 'POST replied') { // an email reply went out
    if (body.offer) st.offers[body.email] = body.offer;
    if (body.book) { const e = st.enquiries.find((x) => body.book.ref && x.ref === body.book.ref) ?? add(st, now, body.book, 'email'); put(st, now, e, { status: BOOKED, slot: body.book.slot }); }
    return {};
  }
  if (route === 'POST matters') {
    const given = Object.fromEntries(Object.keys(DETAILS).filter((k) => body.given?.[k]).map((k) => [k, trim(body.given[k], 20000)])), name = trim(body.name, 120);
    if (!name) throw new Error('Give the matter a name first');
    const m = id ? find(st.matters) : { id: crypto.randomUUID() };
    Object.assign(m, { name, given, saved: now.day });
    if (!id) st.matters.push(m);
    return { id: m.id };
  }
  if (what === 'leads') return handleLeads(st, method, id, action, body, now, log, (b) => add(st, now, b, 'lead'));
  if (route === 'POST leadtexts') { if (!(body.key in LEAD_TEXTS)) throw new Error('Unknown message'); st.leadTexts[body.key] = { subject: trim(body.subject, 150), text: trim(body.text, 4000) }; return {}; }
  if (route === 'POST queue') { for (const m of body.items) handleLeads(st, 'POST', m.id, 'queue', { ...m, first: body.items.length === 1 }, now, log); log(st, now, 'Leads Hunter', `Approved ${body.items.length} message${body.items.length === 1 ? '' : 's'}`); return {}; }
  if (route === 'POST pipeline') {
    const p = st.pipeline, { key, value } = body;
    if (key === 'registry') { if (value && !registryFresh(value, now.day)) throw new Error('Use a date in the last 30 days'); p.registry = value; return {}; }
    if (!['add', 'ask', 'follow', 'report', 'greet'].includes(key)) throw new Error('Unknown agent');
    if (value && (key === 'ask' || key === 'follow')) {
      if (!registryFresh(p.registry, now.day)) throw new Error('First fill in the date on which your list was checked against the National Opt-Out Registry');
      for (const k of key === 'ask' ? ['ask'] : ['yes', 'yes2', 'yes3']) st.leadTexts[k] = wording(st, k); // the agents send only words that were saved
    }
    if (key === 'greet') Object.assign(p, { greeting: AUTOMATIC.greeting[1], safety: SAFETY });
    p[key] = Boolean(value); log(st, now, 'Leads Hunter', `Turned the ${{ add: 'Finder', ask: 'Sender', follow: 'Follow-up', report: 'Reporter', greet: 'Receptionist' }[key]} agent ${value ? 'on' : 'off'}`);
    return {};
  }
  if (route === 'DELETE matters') { const m = find(st.matters); st.matters = st.matters.filter((x) => x !== m); return {}; }
  if (route === 'POST settings') {
    const v = trim(body.value, 1500), k = body.key;
    const ok = k === 'times' ? list(v).length > 0 && list(v).every((t) => TIME.test(t)) : k === 'closed' && list(v).every((t) => /^\d{4}-\d{2}-\d{2}$/.test(t) && !Number.isNaN(Date.parse(t)));
    if (!ok) throw new Error('Please check that setting');
    st.settings[k] = v;
    return {};
  }
  throw new Error('Not found');
}
