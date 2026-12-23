// The slides play by themselves. Arrow keys, space, a click or a swipe take over and pause them; P plays again.
// Parts marked "fragment" wait for their own step.
const stage = document.getElementById('stage'), slides = [...stage.querySelectorAll('section')];
const [back, count, next, share] = ['back', 'count', 'next', 'share'].map(id => document.getElementById(id));
const play = document.createElement('button'), line = document.createElement('div');
play.id = 'play'; line.id = 'line';
next.after(play); document.body.append(line);
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
let at = 0, step = 0, turned = false, playing = !calm, shown = -1, clock = null;

// Titles arrive word by word, and "words" boxes as if someone writes them.
const split = (el) => {
  const all = [];
  [...el.childNodes].forEach((n) => {
    if (n.nodeType !== 3) return;
    const f = document.createDocumentFragment();
    n.data.split(/(\s+)/).forEach((w) => { if (!w.trim()) return f.append(w); const s = document.createElement('span'); s.className = 'w'; s.textContent = w; s.style.setProperty('--w', all.push(s)); f.append(s); });
    n.replaceWith(f);
  });
};
if (!calm) stage.querySelectorAll('h1, h2, .words').forEach(split);
stage.querySelectorAll('tr, li').forEach((e) => e.style.setProperty('--n', [...e.parentNode.children].indexOf(e)));

// Long enough to read what just appeared.
const wordsIn = (els) => els.reduce((n, e) => n + e.textContent.trim().split(/\s+/).length, 0);
function dwell() {
  const all = parts(), words = step ? wordsIn([all[step - 1]]) : wordsIn([slides[at]]) - wordsIn(all);
  const last = at === slides.length - 1 && step === all.length;
  return Math.min(13000, Math.max(step ? 2800 : 4200, 1600 + words * 230)) + (last ? 5000 : 0);
}
// When the gold line is full, the next part comes. After the last slide it starts again. Nothing moves on in a hidden tab.
function time() {
  clearTimeout(clock);
  line.getAnimations().forEach((a) => a.cancel());
  play.textContent = playing ? 'Pause' : 'Play';
  if (!playing) return;
  const ms = dwell();
  line.animate([{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }], { duration: ms, fill: 'forwards' });
  clock = setTimeout(() => { if (document.hidden) time(); else if (next.disabled) { at = 0; step = 0; draw(); } else go(1); }, ms);
}
function setPlay(on) { playing = on; time(); }

const parts = () => [...slides[at].querySelectorAll('.fragment')];
function draw() {
  if (shown !== at) {
    const old = slides[shown];
    slides.forEach((s, i) => { s.classList.toggle('on', i === at); s.classList.remove('off'); });
    stage.classList.toggle('back', at < shown);
    if (old && !calm) { old.classList.add('off'); setTimeout(() => old.classList.remove('off'), 750); }
    shown = at;
  }
  parts().forEach((p, i) => p.classList.toggle('visible', i < step));
  count.textContent = `${at + 1} / ${slides.length}`;
  back.disabled = at === 0 && step === 0;
  next.disabled = at === slides.length - 1 && step === parts().length;
  history.replaceState(null, '', at ? `#${at + 1}` : location.pathname + location.search);
  time();
}
function go(by) {
  if (by > 0) { if (step < parts().length) step++; else if (at < slides.length - 1) { at++; step = 0; } }
  else if (step > 0) step--;
  else if (at > 0) { at--; step = parts().length; }
  draw();
}
const hand = (by) => { playing = false; go(by); }; // someone took over
// On a phone held upright the slide is turned, so it fills the screen when the phone is tilted.
function fit() {
  const w = innerWidth, h = innerHeight;
  turned = h > w && w < 700;
  const k = turned ? Math.min(h / 1920, w / 1080) : Math.min(w / 1920, h / 1080);
  stage.style.transform = `${turned ? 'rotate(90deg) ' : ''}scale(${k}) translate(-50%, -50%)`;
}
function fromHash() { at = Math.min(slides.length, Math.max(1, parseInt(location.hash.slice(1)) || 1)) - 1; step = 0; draw(); }

addEventListener('keydown', e => {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  if (e.target.closest('button, a') && (e.key === ' ' || e.key === 'Enter')) return;
  if (['ArrowRight', 'ArrowDown', 'PageDown', ' ', 'Enter'].includes(e.key)) { e.preventDefault(); hand(1); }
  if (['ArrowLeft', 'ArrowUp', 'PageUp', 'Backspace'].includes(e.key)) { e.preventDefault(); hand(-1); }
  if (e.key === 'p') setPlay(!playing);
  if (e.key === 'f') document.documentElement.requestFullscreen?.();
});
let from = null;
stage.addEventListener('pointerdown', e => { from = [e.clientX, e.clientY]; });
stage.addEventListener('pointerup', e => {
  if (!from || e.target.closest('a')) return;
  const dx = e.clientX - from[0], dy = e.clientY - from[1], d = turned ? dy : dx;
  from = null;
  hand(d > 40 ? -1 : 1);
});
stage.style.touchAction = 'none';
back.onclick = () => hand(-1);
next.onclick = () => hand(1);
play.onclick = () => setPlay(!playing);
share.onclick = async () => {
  const url = location.origin + location.pathname;
  if (navigator.share) return navigator.share({ title: document.title, url }).catch(() => {});
  await navigator.clipboard.writeText(url);
  share.textContent = 'Link copied';
  setTimeout(() => { share.textContent = 'Share'; }, 2000);
};
addEventListener('resize', fit);
addEventListener('hashchange', fromHash);
fit(); fromHash();
