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
