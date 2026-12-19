// Legal tools page only. Loaded as a module; nothing typed here is saved or sent.
import { addCourtDays } from './court-days.mjs';

const el = (id) => document.getElementById(id);
const rand = (n) => `R${Math.round(n).toLocaleString('en-ZA').replace(/[\s,\u00a0]/g, ' ')}`;
const num = (form, name) => Math.max(0, Number(form.elements[name].value) || 0);
const say = (id, head, text) => {
  const h = document.createElement('p'), p = document.createElement('p');
  h.className = 'ans'; h.textContent = head; p.textContent = text;
  el(id).replaceChildren(h, p);
};

// ---- Date to respond to a summons ----
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const served = el('served').elements.date;
served.max = iso(new Date());
served.addEventListener('input', () => {
  if (!served.value) return;
  if (served.value > served.max) return say('served-out', 'Check the date', 'Enter the day the papers were handed over, not a date in the future.');
  const due = addCourtDays(served.value, 10), left = Math.round((Date.parse(due) - Date.parse(iso(new Date()))) / 864e5);
  const day = new Date(`${due}T12:00`).toLocaleDateString('en-ZA', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  if (left < 0) say('served-out', `This date was ${day}`, 'It may have passed, so call us today. A late notice can sometimes still be accepted if no judgment has been given.');
  else say('served-out', `Act by ${day}`, left === 0 ? 'That is today. Call us now.' : `That is ${left} ${left === 1 ? 'day' : 'days'} from today. Call us well before then.`);
});

// ---- Children's costs, shared by income ----
const costs = el('costs');
costs.addEventListener('input', () => {
  const total = ['home', 'food', 'school', 'health', 'travel', 'other'].reduce((sum, n) => sum + num(costs, n), 0);
  const mine = num(costs, 'mine'), theirs = num(costs, 'theirs');
  if (!total || !(mine + theirs)) return;
  const share = mine / (mine + theirs), pct = Math.round(share * 100);
  say('costs-out', `You ${rand(total * share)}, other parent ${rand(total * (1 - share))}`, `The children's costs come to ${rand(total)} a month. By income, your share is ${pct}% and the other parent's is ${100 - pct}%.`);
});

// ---- Accrual: half the difference between what each estate grew by ----
const accrual = el('accrual');
accrual.addEventListener('input', () => {
  const rise = 1 + num(accrual, 'cpi') / 100;
  const growth = (w) => Math.max(0, num(accrual, `${w}Now`) - num(accrual, `${w}Out`) - num(accrual, `${w}Start`) * rise);
  if (!num(accrual, 'aNow') && !num(accrual, 'bNow')) return;
  const a = growth('a'), b = growth('b'), claim = Math.abs(a - b) / 2;
  say('accrual-out', claim ? `${a < b ? 'You' : 'Your spouse'} may claim ${rand(claim)}` : 'No claim either way', `Your estate grew by ${rand(a)} and your spouse's by ${rand(b)}. The claim is half the difference.`);
});
for (const f of document.forms) f.addEventListener('submit', (e) => e.preventDefault());
