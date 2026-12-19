// Booking page only. Loaded as a module. Nothing is saved: the request goes out in the visitor's own WhatsApp or email.
import { isCourtDay } from './court-days.mjs';

// ---- The firm's consulting hours: change these three lines ----
const TIMES = ['09:00', '11:00', '14:00'];
const WEEKS = 5;
const CLOSED = ['2026-12-21', '2026-12-22', '2026-12-23', '2026-12-24', '2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31']; // extra days off; public holidays are already closed

const form = document.getElementById('book');
const DAY = 864e5;
const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Africa/Johannesburg' });
const iso = (t) => new Date(t).toISOString().slice(0, 10);
const show = (day, options) => new Date(`${day}T12:00Z`).toLocaleDateString('en-ZA', { timeZone: 'UTC', ...options });
const choice = (name, value, label, disabled = false) => {
  const box = document.createElement('label'), input = document.createElement('input'), text = document.createElement('span');
  Object.assign(input, { type: 'radio', name, value, required: true, disabled });
  text.append(...label); box.append(input, text);
  return box;
};

// Weeks start on the Monday of the week that holds tomorrow, the first day that can be booked.
const tomorrow = Date.parse(today) + DAY;
const monday = tomorrow - ((new Date(tomorrow).getUTCDay() + 6) % 7) * DAY;
const days = document.getElementById('days');
for (let i = 0; i < WEEKS * 7; i++) {
  const day = iso(monday + i * DAY);
  if (i % 7 > 4) continue;
  const closed = !isCourtDay(day) || CLOSED.includes(day);
  const number = Object.assign(document.createElement('b'), { textContent: show(day, { day: 'numeric' }) });
  const box = choice('day', day, [show(day, { weekday: 'short' }), number, show(day, { month: 'short' })], day <= today || closed);
  box.firstChild.setAttribute('aria-label', show(day, { weekday: 'long', day: 'numeric', month: 'long' }));
  days.append(box);
}
// A week with nothing left to choose is only clutter.
while (days.children.length && [...days.children].slice(0, 5).every((b) => b.firstChild.disabled)) [...days.children].slice(0, 5).forEach((b) => b.remove());
// The notice removes itself once the break is over.
if (today <= '2027-01-01') document.getElementById('closed').textContent = 'Our office is closed from 21 December to 1 January.';
document.getElementById('times').append(...TIMES.map((t) => choice('slot', t, [t])));

form.addEventListener('change', () => {
  const { day, slot } = Object.fromEntries(new FormData(form));
  if (day) document.getElementById('chosen').textContent = `${show(day, { weekday: 'long', day: 'numeric', month: 'long' })}${slot ? ` at ${slot}` : ''}`;
});
form.addEventListener('submit', (e) => {
  e.preventDefault();
  const d = Object.fromEntries(new FormData(form));
  handOver('booking', d, [`Consultation: ${d.day} ${d.slot}`, `Meet by: ${d.how}`], e.submitter?.value === 'email', document.getElementById('sent'));
});
