// The website assistant. It answers from fixed wording, prepares a request and hands it to the visitor's own WhatsApp or email.
// Only the finished request is saved, through `handOver` in site.js; the rest of the chat is not. The words come from this file only: there is no AI behind it.
import { CLOSED, TIMES } from './hours.mjs';

const calm = matchMedia('(prefers-reduced-motion: reduce)');
const make = (tag, props = {}, ...kids) => { const el = Object.assign(document.createElement(tag), props); el.append(...kids); return el; };
const TOPICS = ['Unopposed divorce', 'Divorce', 'Children', 'Maintenance', 'Property and pensions', 'Settlement agreement', 'Pension fund claim', 'Claim', 'Something else'];
const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Africa/Johannesburg' });
const last = CLOSED.at(-1);

const DANGER = /\b(danger|abus\w*|violen\w*|assault\w*|threat\w*|hit (me|her|him)|hurt|scared|afraid|unsafe|not safe|protection order|suicid\w*|kill)\b/i;
const SAFE = 'If anyone is in danger, call the police on 10111 now. The Gender-Based Violence Command Centre answers day and night on 0800 428 428. Please tell us about any abuse before a mediation is arranged.';
const ANSWERS = [
  [/\b(law firm|are you (an? )?(attorneys?|lawyers?)|legal practice council|registered|consultan(t|cy))\b/i, 'We are a legal consultancy, not a law firm. We mediate, write up what is agreed and handle the administration. We do not act as attorneys or represent anyone in court. When a matter needs an attorney, we allocate one.', 'attorney'],
  [/\b(cost|costs|fee|fees|price|charge|quote|how much)\b/i, 'Clients usually pay once the matter is finalised, often after a pension fund has paid out. The amount depends on the matter, so I cannot give a figure here. You get the amount and the terms in writing before you decide.'],
  [/\b(hour|hours|open|closed|holiday|when are you|time|times)\b/i, `Calls are booked for ${TIMES.join(', ')} on working days, South African time.${last >= today ? ' We are closed from 21 December to 1 January.' : ''}`, 'call'],
  [/\b(41a|directive|compulsory|mandatory|protocol|have to mediate)\b/i, 'Rule 41A asks each side in a High Court matter to say whether it agrees to mediation. The Gauteng Division has its own protocol for civil trials, family disputes included. Rules change, so check the current directive for your court.', 'refer'],
  [/\b(confidential|privacy|private|without prejudice|secret)\b/i, 'Mediation talks are confidential and without prejudice. This assistant does not save the chat. If you send a request at the end, only that request is saved, so that we can reply.'],
  [/\b(allocat\w*|need an? (attorney|lawyer)|find an? (attorney|lawyer)|represent\w*|correspondent)\b/i, 'We look at the type of dispute, the area, the language and who is available, and check names for conflicts. The client then meets the attorney and decides.', 'attorney'],
  [/\b(pensions?|provident|retirement)\b/i, 'When a divorce order gives you a share of a pension, the claim has to be put to the fund. We help with the forms, submit the claim with your written authority and follow it up. The fund decides the claim and pays it.', 'refer'],
  [/\b(unopposed|uncontested|divorce)\b/i, 'We help with unopposed divorces from the first conversation to the final order. An attorney prepares the court papers, and we coordinate the process. If something is still in dispute, we can mediate it.', 'refer'],
  [/\b(document|documents|papers|bring|prepare|checklist)\b/i, "Start with the parties' names, who represents each side, the court and case number, and what is in dispute. There is a checklist on the home page.", 'refer'],
  [/\b(online|video|remote|virtual|zoom|teams|in person|office|address)\b/i, 'Sessions and calls run by phone or video, so nobody has to travel. In-person meetings are not offered at the moment.', 'call'],
  [/\b(how long|duration|days|weeks)\b/i, 'It depends on how much is in dispute and how soon both sides are free. Tell us about the matter and we will suggest a date.', 'refer'],
  [/\b(agree|agreement|settle|settled|order of court)\b/i, 'Agreed points are written down for an attorney to check before anyone signs. The court can then be asked to make the agreement part of its order.'],
  [/\b(mediat\w*|refer|referral|stuck|dispute)\b/i, 'A neutral mediator helps both sides settle what they can. Spouses can come to us directly, and attorneys can refer a matter. I can prepare your request now.', 'refer'],
  [/\b(claims?)\b/i, 'Claims have their own mailbox: claims@bbm.africa. I can also prepare the details for you: choose Start a matter, then Claim.', 'refer'],
  [/\b(e-?mail|mailbox)\b/i, 'Enquiries and referrals: enquiries@bbm.africa. Bookings: bookings@bbm.africa. Claims: claims@bbm.africa.'],
  [/\b(human|person|someone|speak|talk|call me|phone)\b/i, 'Of course. Call 083 762 7112, or send a WhatsApp and a person will reply.'],
];
const TOPIC_HINT = 'What kind of matter is it?';
const FLOWS = {
  refer: { title: 'Start a matter', want: 'Mediation' },
  attorney: { title: 'Request an attorney', want: 'An attorney allocated' },
};
const ASK = [
  ['topic', TOPIC_HINT, TOPICS],
  ['stage', 'How far is it?', ['Not in court yet', 'Summons issued', 'Defended', 'Trial date set']],
  ['area', 'Which court or area? For example, Pretoria High Court.'],
  ['name', 'What is your name? If you are an attorney, please leave out your client\'s name for now.', null, 'name'],
  ['firm', 'Are you an attorney? If so, which law firm are you with?', ['I am not an attorney'], 'organization'],
  ['phone', 'Which number should we use?', null, 'tel'],
  ['safe', 'What is the safest way to reach you?', ['WhatsApp or phone', 'WhatsApp only', 'Phone call only', 'I will contact you']],
];

let box, log, opts, form, field, state = null, turn = 0;
const add = (who, text) => { const p = make('p', { className: who, textContent: text }); log.append(p); log.scrollTop = log.scrollHeight; return p; };
async function say(text) {
  const mine = ++turn;
  opts.replaceChildren();
  const dots = make('p', { className: 'bot dots', ariaHidden: 'true' }, make('i'), make('i'), make('i'));
  log.append(dots); log.scrollTop = log.scrollHeight;
  await new Promise((r) => setTimeout(r, calm.matches ? 0 : 650));
  dots.remove();
  if (mine !== turn) return false;
  add('bot', text);
  return true;
}
const choices = (list) => { opts.replaceChildren(...list.map(([text, run, main]) => make('button', { type: 'button', textContent: text, className: main ? 'main' : '', onclick: run }))); log.scrollTop = log.scrollHeight; };
const menu = () => choices([
  ['Start a matter', () => start('refer')], ['Request an attorney', () => start('attorney')],
  ['Book a call', () => { location.href = 'booking.html'; }], ['How does it work?', () => ask('How does mediation work?')], ['What does it cost?', () => ask('What does it cost?')],
]);

function start(kind) { add('me', FLOWS[kind].title); state = { kind, at: 0, d: { want: FLOWS[kind].want } }; next(); }
async function next() {
  const s = state, q = ASK[s.at];
  if (!q) return finish();
  const [key, text, list, hint] = q;
  if (!(await say(text))) return;
  field.autocomplete = hint ?? 'off'; field.type = key === 'phone' ? 'tel' : 'text'; field.maxLength = key === 'phone' ? 20 : 80;
  field.placeholder = list && key !== 'firm' ? 'Choose above' : 'Type your answer';
  choices([...(list ?? []).map((o) => [o, () => take(o)]), ['Cancel', reset]]);
  if (matchMedia('(hover: hover)').matches) field.focus({ preventScroll: true });
}
function take(value) {
  const [key, , list] = ASK[state.at];
  add('me', value);
  if (key === 'phone' && value.replace(/\D/g, '').length < 9) { say('That number looks too short. Please type it again, starting with 0.').then((ok) => ok && choices([['Cancel', reset]])); return; }
  if (list && key !== 'firm' && !list.includes(value)) { say('Please choose one of these.').then((ok) => ok && choices([...list.map((o) => [o, () => take(o)]), ['Cancel', reset]])); return; }
  state.d[key] = key === 'firm' && value === ASK[state.at][2][0] ? '' : value;
  state.at += 1; next();
}
async function finish() {
  const { d } = state, done = state;
  if (!(await say(`Ready. ${d.want === 'An attorney allocated' ? 'A request for an attorney' : 'Your matter'}: ${d.topic}, ${d.area}, ${d.stage.toLowerCase()}. It opens in your own WhatsApp or email, where you check it and press send.`))) return;
  field.placeholder = 'Type a question';
  const send = (byEmail) => { handOver('enquiry', done.d, [`Stage: ${done.d.stage}`], byEmail, add('bot', '')); log.scrollTop = log.scrollHeight; state = null; menu(); };
  choices([['Send on WhatsApp', () => send(false), true], ['Email it', () => send(true)], ['Start again', reset]]);
  state = { ...done, ready: true };
}
async function reset() { state = null; field.placeholder = 'Type a question'; if (await say('No problem. What would you like to do?')) menu(); }
async function ask(text) {
  add('me', text);
  if (DANGER.test(text)) { state = null; if (await say(SAFE)) menu(); return; }
  const hit = ANSWERS.find(([words]) => words.test(text));
  if (!(await say(hit ? hit[1] : 'I do not have an answer for that. A person can help: call 083 762 7112 or send a WhatsApp.'))) return;
  menu();
  const first = { call: 'Book a call', refer: 'Start a matter', attorney: 'Request an attorney' }[hit?.[2]];
  const b = [...opts.children].find((x) => x.textContent === first);
  if (b) { b.className = 'main'; opts.prepend(b); }
}

function build() {
  log = make('div', { className: 'log', role: 'log', tabIndex: 0, ariaLabel: 'Conversation' });
  opts = make('div', { className: 'opts' });
  field = make('input', { placeholder: 'Type a question', ariaLabel: 'Your message', maxLength: 80, autocomplete: 'off' });
  form = make('form', {}, field, make('button', { textContent: 'Send' }));
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const text = field.value.trim();
    if (!text) return;
    field.value = '';
    if (state && !state.ready && !DANGER.test(text)) take(text); else ask(text);
  });
  const shut = make('button', { type: 'button', textContent: 'Close', onclick: () => toggle(false) });
  box = make('section', { className: 'chat-box', role: 'dialog', ariaLabel: 'BBM Legal assistant', hidden: true },
    make('header', {}, make('div', {}, make('b', { textContent: 'BBM Legal assistant' }), make('small', { textContent: 'Automatic replies. Only a request you send is saved.' })), shut),
    log, opts, form,
    make('a', { className: 'direct', href: 'https://wa.me/27837627112', target: '_blank', rel: 'noopener', textContent: 'Open WhatsApp without the assistant' }));
  document.body.append(box);
  box.addEventListener('keydown', (e) => { if (e.key === 'Escape') toggle(false); });
}

let from;
async function toggle(open, kind) {
  if (!box) build();
  if (open) {
    from = document.activeElement; box.hidden = false; opener.setAttribute('aria-expanded', 'true');
    if (matchMedia('(hover: hover)').matches) field.focus({ preventScroll: true });
    if (kind) start(kind);
    else if (!log.children.length && await say('Good day. I can answer common questions, or prepare a message for you to send on WhatsApp. What do you need?')) menu();
  } else { box.hidden = true; opener.setAttribute('aria-expanded', 'false'); from?.focus?.({ preventScroll: true }); }
}

// Without a script the button in the corner is still a plain WhatsApp link.
const link = document.querySelector('.dock a[href*="wa.me"]');
const opener = make('button', { type: 'button', textContent: 'WhatsApp', className: 'ask-us' });
opener.setAttribute('aria-expanded', 'false');
opener.addEventListener('click', () => toggle(!box || box.hidden));
link.replaceWith(opener);
document.querySelectorAll('[data-ask]').forEach((b) => b.addEventListener('click', () => toggle(true, b.dataset.ask)));
