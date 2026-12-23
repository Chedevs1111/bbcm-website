// Arrow keys, space, a click or a swipe move the slides. Parts marked "fragment" wait for their own step.
const stage = document.getElementById('stage'), slides = [...stage.querySelectorAll('section')];
const [back, count, next, share] = ['back', 'count', 'next', 'share'].map(id => document.getElementById(id));
let at = 0, step = 0, turned = false;

const parts = () => [...slides[at].querySelectorAll('.fragment')];
function draw() {
  slides.forEach((s, i) => s.classList.toggle('on', i === at));
  parts().forEach((p, i) => p.classList.toggle('visible', i < step));
  count.textContent = `${at + 1} / ${slides.length}`;
  back.disabled = at === 0 && step === 0;
  next.disabled = at === slides.length - 1 && step === parts().length;
  history.replaceState(null, '', at ? `#${at + 1}` : location.pathname + location.search);
}
function go(by) {
  if (by > 0) { if (step < parts().length) step++; else if (at < slides.length - 1) { at++; step = 0; } }
  else if (step > 0) step--;
  else if (at > 0) { at--; step = parts().length; }
  draw();
}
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
  if (['ArrowRight', 'ArrowDown', 'PageDown', ' ', 'Enter'].includes(e.key)) { e.preventDefault(); go(1); }
  if (['ArrowLeft', 'ArrowUp', 'PageUp', 'Backspace'].includes(e.key)) { e.preventDefault(); go(-1); }
  if (e.key === 'f') document.documentElement.requestFullscreen?.();
});
let from = null;
stage.addEventListener('pointerdown', e => { from = [e.clientX, e.clientY]; });
stage.addEventListener('pointerup', e => {
  if (!from || e.target.closest('a')) return;
  const dx = e.clientX - from[0], dy = e.clientY - from[1], d = turned ? dy : dx;
  from = null;
  go(d > 40 ? -1 : 1);
});
stage.style.touchAction = 'none';
back.onclick = () => go(-1);
next.onclick = () => go(1);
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
