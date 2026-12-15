const $ = (s) => document.querySelector(s);

// Background film: plays unless the visitor prefers less motion; always pausable.
const film = $('#film'), pause = $('#pause');
const label = () => {
  const t = film.paused ? 'Play' : 'Pause';
  pause.textContent = `${t} video`;
  pause.setAttribute('aria-label', `${t} background video`);
};
film.addEventListener('play', label);
film.addEventListener('pause', label);
pause.addEventListener('click', () => (film.paused ? film.play() : film.pause()));
if (!matchMedia('(prefers-reduced-motion: reduce)').matches) film.play().catch(() => {});
label();

// Phone menu
const menu = $('.menu'), nav = $('#nav');
const setMenu = (open) => { nav.classList.toggle('open', open); menu.setAttribute('aria-expanded', open); };
menu.addEventListener('click', () => setMenu(!nav.classList.contains('open')));
nav.addEventListener('click', (e) => { if (e.target.closest('a')) setMenu(false); });
addEventListener('keydown', (e) => { if (e.key === 'Escape') setMenu(false); });

// Summons preview. textContent only, so typed text can never become markup.
const form = $('#f');
const blank = { p: 'Full name of plaintiff', d: 'Full name of defendant' };
const draw = () => {
  const v = Object.fromEntries(new FormData(form));
  document.querySelectorAll('[data-o]').forEach((el) => {
    el.textContent = v[el.dataset.o].trim() || blank[el.dataset.o];
  });
  $('[data-m]').textContent = v.m;
};
form.addEventListener('input', draw);
form.addEventListener('submit', (e) => e.preventDefault());
draw();

// The full demo loads only when asked for.
$('#open').addEventListener('click', () => {
  const f = document.createElement('iframe');
  f.src = 'https://chedevs1111.github.io/bbcm-summons/';
  f.title = 'BBCM Summons live demo';
  $('#demo').replaceChildren(f);
  f.focus();
});
