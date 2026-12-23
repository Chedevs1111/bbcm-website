/**
 * What an email wants, and the reply to prepare. No page code here, so every rule can be tested.
 * Every reply is checked and sent by a person.
 */
import { isCourtDay } from '../court-days.mjs';
import { readEnquiry, slotText } from './enquiries.mjs';
import { DOCUMENTS } from './documents.mjs';
import { BOOKING_PAGE, boxOf } from './mailboxes.mjs';

const DAY = 864e5;

/** South African clock (UTC+2 all year), whatever the server uses. */
export function clock(ms = Date.now()) {
  const iso = new Date(ms + 2 * 36e5).toISOString();
  return { day: iso.slice(0, 10), time: iso.slice(11, 16), at: iso.slice(0, 16).replace('T', ' '), weekday: new Date(ms + 2 * 36e5).getUTCDay() };
}
export const addDays = (day, n) => new Date(Date.parse(day) + n * DAY).toISOString().slice(0, 10);
export const list = (value) => String(value ?? '').split(/[,;\s]+/).filter(Boolean);

/** Open times from tomorrow for five weeks, earliest first. */
export function openSlots(settings, taken, today, weeks = 5) {
  const closed = new Set(list(settings.closed)), busy = new Set(taken), out = [];
  for (let i = 1; i <= weeks * 7; i++) {
    const day = addDays(today, i);
    if (!isCourtDay(day) || closed.has(day)) continue;
    for (const t of list(settings.times)) if (!busy.has(`${day} ${t}`)) out.push(`${day} ${t}`);
  }
  return out;
}

const first = (name) => (String(name ?? '').match(/^[\p{L}'-]{2,20}/u)?.[0] ?? '');
const hello = (name) => `Good day${first(name) ? ` ${first(name)}` : ''},`;
const SIGN = '\n\nBBM Legal\n083 762 7112\n\nThis is an automatic reply from the firm\'s digital assistant. It is not legal advice. If you are in danger, call 10111 or 0800 428 428.';
const by = (how) => (how ? `, by ${how.toLowerCase().replace('whatsapp', 'WhatsApp')}` : '');

export const REPLIES = {
  confirmed: (e) => `${hello(e.name)}\n\nYour consultation with BBM Legal is confirmed for ${slotText(e.slot)}${by(e.how)}.${e.ref ? ` Your reference is ${e.ref}.` : ''}\n\nPlease have the names of both sides and the case number ready, if there is one. To change the time, reply to this email or call us.${SIGN}`,
  received: (e) => `${hello(e.name)}\n\nThank you. We received your request${e.slot ? ` for ${slotText(e.slot)}` : ''} and will contact you to confirm.${SIGN}`,
  reminder: (e) => `${hello(e.name)}\n\nA reminder of your consultation with BBM Legal on ${slotText(e.slot)}${by(e.how)}. If you need to change it, reply to this email or call us.${SIGN}`,
  offer: (name, slots) => slots.length
    ? `${hello(name)}\n\nThank you for contacting BBM Legal. These times are open for a consultation:\n\n${slots.map((s, i) => `${i + 1}. ${slotText(s)}`).join('\n')}\n\nReply with 1, 2 or 3 to book one, or choose another time here: ${BOOKING_PAGE}${SIGN}`
    : `${hello(name)}\n\nThank you for contacting BBM Legal. We have no open times in the next few weeks, so a person will contact you.${SIGN}`,
  documents: (name, docs) => `${hello(name)}\n\nHere is what you asked for: ${docs.map((d) => d.title.toLowerCase()).join(', ')}.\n\nIf you would like to talk it through, you can book a consultation here: ${BOOKING_PAGE}${SIGN}`,
  claim: (name) => `${hello(name)}\n\nThank you for your email about a claim. We received it and a person will reply.\n\nPlease send us the names of both sides, the claim or case number, the date it happened, and a short description, with the papers you already have.${SIGN}`,
  receipt: (name) => `${hello(name)}\n\nThank you for your email. We received it and a person will reply.\n\nTo book a consultation, choose a time here: ${BOOKING_PAGE}\nFor our document checklist, reply with the word "checklist".${SIGN}`,
};

/** Only the new part of a reply, without the email it answers. */
export const fresh = (text) => text.split(/\n(?:>|On .{5,120}wrote:|-{2,} ?Original Message|From: .+\n(?:Sent|Date): )/i)[0].trim();

const URGENT = /\b(urgent|emergency|danger|abus\w+|violen\w+|assault\w*|threat\w*|hit me|hurt me|scared|afraid|protection order|kidnap\w*|suicid\w*)\b/i;

/**
 * mail → { intent, urgent, docs?, slot?, booking? }
 * `offer` is the list of times this person was last sent, or [].
 */
export function understand(mail, offer = []) {
  const text = fresh(mail.text), both = `${mail.subject}\n${text}`;
  const urgent = URGENT.test(both);
  const suspect = /\b(spf|dmarc)=fail\b/i.test(mail.headers['authentication-results'] ?? '');
  if (suspect) return { intent: 'suspect', urgent };
  const web = readEnquiry(mail.text);
  if (web.ref && web.name) return { intent: web.slot ? 'website booking' : 'website enquiry', urgent, booking: web };
  const pick = text.match(/^\W*(?:option |number |time )?([123])\b[\s.!)]*(?:please|thanks?|thank you)?[\s.!]*(?:\n|$)/i)?.[1];
  if (pick && offer[pick - 1]) return { intent: 'chose a time', urgent, slot: offer[pick - 1] };
  if (/\b(cancel|reschedul\w+|postpone|change (my|the) (time|booking|appointment|consultation))\b/i.test(both)) return { intent: 'change a booking', urgent };
  const docs = DOCUMENTS.filter((d) => d.auto && d.words.test(both));
  if (docs.length) return { intent: 'asked for documents', urgent, docs: docs.map((d) => d.id) };
  if (/\b(book(ing)?|appointment|consult(ation)?|meeting|available times?)\b/i.test(both)) return { intent: 'wants a consultation', urgent };
  if (boxOf(mail.headers.to) === 'claims') return { intent: 'claim', urgent };
  return { intent: 'other', urgent };
}
