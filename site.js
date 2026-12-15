const $ = (s) => document.querySelector(s);
const calm = matchMedia('(prefers-reduced-motion: reduce)');

// ---- Live background: fine gold lines, like the engraving on a certificate ----
const TONES = {
  light: { ink: '150,112,22', alpha: 0.17, lines: 22, y: 0.55, amp: 0.3 },
  hero: { ink: '227,192,75', alpha: 0.2, lines: 20, y: 0.72, amp: 0.2 },
  dark: { ink: '227,192,75', alpha: 0.24, lines: 26, y: 0.45, amp: 0.3 },
};
const sheets = [...document.querySelectorAll('canvas')].map((el) => ({ el, ctx: el.getContext('2d'), ...TONES[el.dataset.tone] }));

function fit() {
  const d = Math.min(devicePixelRatio || 1, 1.5);
  for (const s of sheets) {
    s.w = s.el.clientWidth; s.h = s.el.clientHeight;
    s.el.width = s.w * d; s.el.height = s.h * d;
    s.ctx.setTransform(d, 0, 0, d, 0, 0);
  }
}
function paint(t) {
  for (const s of sheets) {
    const box = s.el.getBoundingClientRect();
    if (box.bottom < 0 || box.top > innerHeight) continue;
    const { ctx, w, h } = s;
    ctx.clearRect(0, 0, w, h);
    ctx.lineWidth = 1;
    ctx.strokeStyle = `rgba(${s.ink},${s.alpha})`;
    ctx.beginPath();
    for (let i = 0; i < s.lines; i++) {
      for (let x = -10; x <= w + 10; x += 10) {
        const y = h * s.y + Math.min(h, 900) * s.amp
          * Math.sin(x * 0.0042 + t * 0.22 + i * 0.075) * Math.cos(x * 0.0017 - t * 0.13 + i * 0.05);
        x < 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
      }
    }
    ctx.stroke();
  }
}

// ---- One switch for the film, the background and the logo ----
const film = $('#film'), pause = $('#pause');
let moving = false, clock = 0, last = 0;
function frame(now) {
  if (!moving) return;
  if (now - last > 32) { clock += Math.min(now - last, 100) / 1000; last = now; paint(clock); }
  requestAnimationFrame(frame);
}
function setMotion(on) {
  const start = on && !moving;
  moving = on;
  document.body.classList.toggle('still', !on);
  pause.textContent = on ? 'Pause motion' : 'Play motion';
  if (on) film.play().catch(() => {}); else film.pause();
  if (start) requestAnimationFrame(frame);
}
pause.addEventListener('click', () => setMotion(!moving));
addEventListener('resize', () => { fit(); paint(clock); });
addEventListener('scroll', () => { if (!moving) paint(clock); }, { passive: true });
fit(); paint(0); setMotion(!calm.matches);

// ---- Phone menu ----
const menu = $('.menu'), nav = $('#nav');
const setMenu = (open) => { nav.classList.toggle('open', open); menu.setAttribute('aria-expanded', open); };
menu.addEventListener('click', () => setMenu(!nav.classList.contains('open')));
nav.addEventListener('click', (e) => { if (e.target.closest('a')) setMenu(false); });
addEventListener('keydown', (e) => { if (e.key === 'Escape') setMenu(false); });

// ---- Property guide ----
const STEPS = {
  start: { q: 'What kind of marriage do you have?', o: [['Civil marriage in South Africa', 'anc'], ['Customary marriage', 'custom'], ['Married in another country', 'abroad']] },
  anc: { q: 'Did you sign an antenuptial contract before the wedding?', o: [['Yes', 'accrual'], ['No', 'community'], ["I'm not sure", 'unsure']] },
  accrual: { q: 'Does the contract exclude the accrual system?', o: [['Yes, it excludes accrual', 'without'], ['No, accrual applies', 'with'], ["I'm not sure", 'unsure']] },
  community: { a: 'Probably in community of property', t: 'You usually share one joint estate, including debts, and each of you is entitled to half.' },
  with: { a: 'Probably out of community, with accrual', t: 'You each keep your own estate, but the growth during the marriage is usually shared when it ends.' },
  without: { a: 'Probably out of community, without accrual', t: 'You each usually keep what is yours. In some marriages a court can still order a fair transfer of assets.' },
  custom: { a: 'It depends on your marriage', t: 'A customary marriage with one wife is often in community of property. Where there is more than one wife, or a contract, the position can differ.' },
  abroad: { a: "Another country's law may apply", t: 'The property rules can depend on where you were living, and intended to live, when you married. Bring your foreign marriage certificate.' },
  unsure: { a: "That's fine, we can find out", t: 'Antenuptial contracts are registered at the Deeds Office, so a copy can usually be traced. Bring your marriage certificate.' },
};
const ask = $('#ask');
const make = (tag, text, cls) => Object.assign(document.createElement(tag), { textContent: text, className: cls || '' });
function show(id, focus) {
  const s = STEPS[id], opts = make('div', '', 'opts');
  const option = (text, to) => {
    const b = make('button', text); b.type = 'button';
    b.addEventListener('click', () => show(to, true)); opts.append(b);
  };
  const head = make('p', s.q || s.a, s.q ? 'q' : 'ans');
  head.tabIndex = -1;
  if (s.q) s.o.forEach(([text, to]) => option(text, to));
  if (id !== 'start') option('Start again', 'start');
  ask.replaceChildren(head, ...(s.t ? [make('p', s.t), make('p', 'This is a guide, not legal advice. We will confirm it with you.')] : []), opts);
  if (focus) head.focus({ preventScroll: true });
}
show('start');

// ---- Checklist: never stored, because the computer may be shared ----
const ticks = [...document.querySelectorAll('#list input')];
const tally = () => {
  const n = ticks.filter((t) => t.checked).length;
  $('#prog').value = n;
  $('#done').textContent = n === ticks.length ? 'All ready. Well done.' : `${n} of ${ticks.length} ready`;
};
$('#list').addEventListener('change', tally); tally();
$('#print').addEventListener('click', () => { document.body.classList.add('only-list'); print(); });
addEventListener('afterprint', () => document.body.classList.remove('only-list'));

// ---- Enquiry: hands a drafted message to the visitor's own email app ----
const enquiryLink = (d) => {
  const body = `Name: ${d.name}\nPhone: ${d.phone}\nHelp needed: ${d.topic}\nBest time to call: ${d.time}\n\nPlease contact me to arrange a first conversation.`;
  return `mailto:info@bbcmsummons.co.za?subject=${encodeURIComponent(`Website enquiry: ${d.topic}`)}&body=${encodeURIComponent(body)}`;
};
$('#enquiry').addEventListener('submit', (e) => {
  e.preventDefault();
  location.href = enquiryLink(Object.fromEntries(new FormData(e.target)));
  $('#sent').textContent = 'Your email app should now be open. If it is not, call 083 762 7112 or write to info@bbcmsummons.co.za.';
});

// ---- Leave site: replaces this page, so Back does not return to it ----
$('#leave').addEventListener('click', () => location.replace('https://www.google.com/'));
