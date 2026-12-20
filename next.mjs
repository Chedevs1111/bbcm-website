// Home page only: the card in the first screen names the next day the firm takes consultations.
import { isCourtDay } from './court-days.mjs';
import { CLOSED, TIMES } from './hours.mjs';

const DAY = 864e5, card = document.getElementById('next');
let t = Date.parse(new Date().toLocaleDateString('en-CA', { timeZone: 'Africa/Johannesburg' })), day;
do { t += DAY; day = new Date(t).toISOString().slice(0, 10); } while (!isCourtDay(day) || CLOSED.includes(day));
const show = (options) => new Date(t).toLocaleDateString('en-ZA', { timeZone: 'UTC', ...options });
card.querySelector('b').textContent = show({ day: 'numeric' });
card.querySelector('span').textContent = `Next open day: ${show({ weekday: 'long' })}`;
card.querySelector('.when').textContent = show({ month: 'long', year: 'numeric' });
card.querySelector('.times').replaceChildren(...TIMES.map((x) => Object.assign(document.createElement('i'), { textContent: x })));
card.href = `booking.html?day=${day}`;
card.hidden = false;
