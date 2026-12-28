/**
 * BBM Leads Hunter: what a lead is, and what may happen to it.
 * The law (POPIA, section 69) allows one message to ask permission. Marketing goes only to someone who said yes.
 * pipeline.php checks the same rules again before anything is sent.
 */
import { waNumber } from './enquiries.mjs';

export const STAGES = ['New', 'Asked', 'Replied', 'Said yes', 'Client'];
export const DAILY = 30;
const EMAIL = /[^\s@<>"',;:()[\]]+@[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,}/gi;
const PHONE = /\+(?!27)[1-9](?:[\s().-]{0,2}\d){7,13}(?!\d)|(?<![\d+])(?:\+?27[\s-]?(?:\(0\)[\s-]?)?|\(?0)\d{2}\)?[\s-]?\d{3}[\s-]?\d{4}(?!\d)/g;
const SITE = /(?:https?:\/\/|www\.)[^\s<>"',;]+/gi;
const SIZE = { name: 100, email: 120, phone: 24, site: 200, place: 60, about: 120, found: 100, note: 300 };
const trim = (v, n) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, n);

export const TEXTS = {
  ask: ['First email to a business', 'May we email you about mediation?', 'Good day {name},\n\nWe are BBM Legal, a legal consultancy that mediates divorce and family matters. We are not a law firm. We help parties settle disputes without a trial, and we allocate matters to attorneys.\n\nMay we send you information about our services by email or WhatsApp?\n\nPlease reply YES or NO.\n\nKind regards\nBBM Legal'],
  wrote: ['First email to someone who wrote to us', 'Would you like to hear from us?', 'Good day {name},\n\nThank you for writing to BBM Legal before. We would like to know whether we can still help.\n\nMay we contact you by email or WhatsApp about our services?\n\nPlease reply YES or NO.\n\nKind regards\nBBM Legal'],
  yes: ['Follow-up 1, after a yes', 'How BBM Legal can help', 'Good day {name},\n\nThank you for agreeing to hear from us.\n\nBBM Legal arranges mediation for attorneys and their clients, by video or phone. Would a short call suit you this week? Reply with a day and time, or book at https://bbm.africa/booking.html\n\nKind regards\nBBM Legal'],
  yes2: ['Follow-up 2, four days later', 'A matter that could be settled', 'Good day {name},\n\nDo you have a divorce or family matter in {town} that is stuck? We arrange mediation by video or phone, so that both sides can talk before more is spent on court.\n\nReply with a day and time for a short call, or book at https://bbm.africa/booking.html\n\nKind regards\nBBM Legal'],
  yes3: ['Follow-up 3, a week later', 'Shall we stay in touch?', 'Good day {name},\n\nThis is our last message for now. If a matter needs mediation later, reply to this email or WhatsApp 083 762 7112 and we will arrange it.\n\nKind regards\nBBM Legal'],
  chat: ['First WhatsApp', '', 'Good day {name}, this is BBM Legal, a legal consultancy that mediates divorce and family matters. We are not a law firm.\n\nMay we send you information about our services by WhatsApp or email? Please reply YES or NO.'],
  chatYes: ['WhatsApp to a firm that said yes', '', 'Good day {name}, this is BBM Legal. Thank you for agreeing to hear from us. We arrange mediation for attorneys and their clients, by video or phone.\n\nWould a short call suit you this week? Reply with a day and time, or book at https://bbm.africa/booking.html'],
};
export const chatFor = (lead) => lead.stage === 'Said yes' ? 'chatYes' : 'chat';
/** The end of each WhatsApp to a law firm. */
export const chatEnding = (lead) => lead.stage === 'Said yes' ? '\n\nReply STOP and we will not write again.' : `\n\nWe found your number in ${lead.found}. We ask once. Reply NO, or do not reply, and you will get no marketing from us.`;
export const textFor = (lead) => lead.stage === 'Said yes' ? ['yes', 'yes2', 'yes3'][Math.min(lead.step ?? 0, 2)] : lead.about === 'Wrote to us' ? 'wrote' : 'ask';
export const wording = (st, key) => ({ subject: st.leadTexts[key]?.subject || TEXTS[key][1], text: st.leadTexts[key]?.text || TEXTS[key][2] });
export const fill = (text, lead) => text.replaceAll('{name}', lead.name || 'Sir or Madam').replaceAll('{town}', (lead.place || '').split(',')[0].trim() || 'your area');
/** Automatic emails need a list that was checked against the National Opt-Out Registry in the last 30 days. */
export const registryFresh = (date, today) => /^\d{4}-\d\d-\d\d$/.test(date) && date <= today && Date.parse(today) - Date.parse(date) <= 30 * 864e5;
/** A number WhatsApp can use. South African landlines cannot. */
export const canChat = (l) => { const n = waNumber(l.phone); return Boolean(n) && ['New', 'Said yes'].includes(l.stage) && (!n.startsWith('27') || /^27[678]/.test(n)); };
export const canWrite = (l) => Boolean(l.email) && ['New', 'Said yes'].includes(l.stage);
/** The end of each email. The server adds it, so it cannot be left out; this copy is only for the preview. */
export const ending = (lead) => `\n\n--\nBBM Legal, 083 762 7112, enquiries@bbm.africa\n${lead.stage === 'Said yes' ? `You said yes to our emails on ${lead.yes}. Reply STOP and we will not write again.` : `Where we found your address: ${lead.found}. We write once to ask. Reply NO, or do not reply, and you will get no marketing from us.`}`;

export const phonesIn = (text) => [...new Set((text.match(PHONE) ?? []).map((p) => p.trim()))];
/** Finds each email, number and website in pasted text. A line is one lead; a website without an email is read afterwards. */
export function readText(text, found) {
  const leads = [], sites = [];
  for (const line of text.split(/\n+/)) {
    const emails = line.match(EMAIL) ?? [], phones = phonesIn(line), web = (line.match(SITE) ?? []).map((u) => u.replace(/[.)]+$/, ''));
    const name = trim(line.replace(SITE, ' ').replace(EMAIL, ' ').replace(PHONE, ' ').replace(/\b(tel|phone|cell|email|e-mail|website|web)\b\.?:?/gi, ' ').replace(/[<>"|;,\t]+/g, ' ').replace(/^[\s:-]+|[\s:-]+$/g, ''), SIZE.name);
    if (emails.length) emails.forEach((email, i) => leads.push({ name: emails.length === 1 ? name : '', email, phone: phones[i] ?? (emails.length === 1 ? phones[0] : ''), site: web[0] ?? '', about: 'Added by us', found }));
    else if (web.length) sites.push(...web.map((site) => ({ name, phone: phones[0] ?? '', site, about: 'Added by us', found })));
    else if (phones.length && name) leads.push({ name, phone: phones[0], email: '', site: '', about: 'Added by us', found });
  }
  return { leads, sites };
}
/** What a reply seems to say. Only a plain refusal is acted on by itself; a yes is always confirmed by a person. */
export const answerIn = (text) => /^\W*(no|nee|stop|unsubscribe|remove me)\b/i.test(text) ? 'no' : /^\W*(yes|ja)\b/i.test(text) ? 'yes' : '';

const number = (p) => p.replace(/\D/g, '').replace(/^27/, '').replace(/^0+/, '');
const same = (a, b) => (a.email && a.email === b.email) || (a.phone && number(a.phone) === number(b.phone) && (!a.email || !b.email));

export function handleLeads(st, method, id, action, body, now, log, addEnquiry) {
  const lead = id && (st.leads.find((l) => l.id === id) ?? (() => { throw new Error('That lead is no longer here'); })());
  const clean = (b) => { const d = Object.fromEntries(Object.entries(SIZE).filter(([k]) => k in b).map(([k, n]) => [k, trim(b[k], n)])); if (d.email) { d.email = d.email.toLowerCase(); if (d.email.replace(EMAIL, '') !== '') throw new Error('That is not an email address'); } return d; };
  const forget = (l) => { if (l.email && !st.never.includes(l.email)) st.never.push(l.email); const n = waNumber(l.phone); if (n && !st.never.includes(n)) st.never.push(n); Object.assign(l, { stage: 'Said no', phone: '', site: '', note: '', reply: '', queue: null, no: now.day }); };

  if (method === 'POST' && !id) {
    let added = 0, known = 0;
    for (const raw of body.items ?? []) {
      let d; try { d = clean(raw); } catch { continue; }
      if (!d.email && !d.phone) continue;
      const old = st.leads.find((l) => same(l, d));
      if (old || st.never.includes(d.email) || st.never.includes(waNumber(d.phone)) || st.enquiries.some((e) => same({ email: (e.email || '').toLowerCase(), phone: e.phone || '' }, d))) {
        if (old?.stage === 'New') for (const k of ['email', 'phone', 'site', 'place']) if (d[k] && !old[k]) old[k] = d[k];
        known++; continue;
      }
      if (st.leads.length >= 2000) throw new Error('The list is full at 2,000 leads. Remove some first.');
      st.leads.push({ ...Object.fromEntries(Object.keys(SIZE).map((k) => [k, ''])), ...d, id: crypto.randomUUID(), stage: 'New', added: now.day, asked: '', yes: '', last: '', reply: '' });
      added++;
    }
    if (added) log(st, now, 'Leads Hunter', `Added ${added} lead${added === 1 ? '' : 's'}`);
    return { added, known };
  }
  if (method === 'PATCH') {
    const d = clean(body);
    // The address that was asked is the address that answers, so it cannot be swapped afterwards.
    if (d.email !== undefined && d.email !== lead.email && lead.stage !== 'New') throw new Error('The email address cannot change after we wrote to it');
    if (d.email && (st.never.includes(d.email) || st.leads.some((l) => l !== lead && l.email === d.email))) throw new Error('That address is already on the list, or said no');
    Object.assign(lead, d); return {};
  }
  if (method === 'DELETE') { st.leads = st.leads.filter((l) => l !== lead); return {}; }
  // A member approved these words. The Sender agent on the server sends them, one at a time in office hours. An email to a single firm goes before a batch.
  if (method === 'POST' && action === 'queue') {
    const subject = trim(body.subject, 150), text = String(body.text ?? '').trim().slice(0, 4000);
    if (body.via === 'whatsapp') { // Meta's approved words, sent by the server. Only after a yes.
      if (lead.stage !== 'Said yes' || !canChat(lead) || st.never.includes(waNumber(lead.phone))) throw new Error('The desk may send WhatsApps by itself only to firms that said yes');
      Object.assign(lead, { queue: { via: 'whatsapp', at: `${now.at} ${String(st.leads.indexOf(lead)).padStart(4, '0')}` }, error: '' }); return {};
    }
    if (!canWrite(lead) || st.never.includes(lead.email)) throw new Error('We may only write once to ask, and again after a yes');
    if (!subject || !text) throw new Error('Write the subject and the message first');
    if (lead.stage === 'New' && !lead.found) throw new Error('Say where this address came from first');
    Object.assign(lead, { queue: { subject, text, at: `${body.first ? '0' : now.at} ${String(st.leads.indexOf(lead)).padStart(4, '0')}` }, error: '' }); return {};
  }
  if (method === 'POST' && action === 'unqueue') { lead.queue = null; return {}; }
  if (method === 'POST' && action === 'yes') {
    if (!lead.asked) throw new Error('Ask this lead first');
    Object.assign(lead, { stage: 'Said yes', yes: now.day }); log(st, now, 'Leads Hunter', `${lead.name || lead.email} said yes`); return {};
  }
  if (method === 'POST' && action === 'no') { forget(lead); return {}; }
  if (method === 'POST' && action === 'client') {
    // A firm that answered by WhatsApp is already on the WhatsApp screen.
    if (!waNumber(lead.phone) || !st.enquiries.some((e) => waNumber(e.phone) === waNumber(lead.phone))) addEnquiry({ name: lead.name || lead.email, email: lead.email, phone: lead.phone, note: lead.note });
    lead.stage = 'Client'; return {};
  }
  throw new Error('Not found');
}
