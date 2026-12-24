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

// ---- Silk: slow navy and gold folds, drawn once per frame by the graphics chip and shared by every section ----
const silk = document.createElement('canvas');
const gl = silk.getContext('webgl', { alpha: false, antialias: false, powerPreference: 'low-power' });
let fold = null;
if (gl) {
  const part = (type, src) => { const x = gl.createShader(type); gl.shaderSource(x, src); gl.compileShader(x); return x; };
  const prog = gl.createProgram();
  gl.attachShader(prog, part(gl.VERTEX_SHADER, 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}'));
  gl.attachShader(prog, part(gl.FRAGMENT_SHADER, `precision mediump float;uniform vec2 size;uniform float t;
    void main(){
      vec2 u=gl_FragCoord.xy/size;vec2 q=u*vec2(size.x/size.y,1.)*1.7;
      for(int i=1;i<5;i++){float n=float(i);q.x+=.42/n*sin(n*1.7*q.y+t*.16+n*1.3);q.y+=.36/n*cos(n*1.5*q.x-t*.13+n*.7);}
      float f=.5+.5*sin(q.x*1.6+q.y*2.1),edge=pow(1.-abs(2.*f-1.),7.);
      vec3 c=mix(vec3(.022,.04,.085),vec3(.075,.15,.33),smoothstep(.1,.95,.5+.5*sin(q.y*1.8)));
      c=mix(c,vec3(.25,.19,.05),.55*smoothstep(.55,1.,f));c+=vec3(.89,.75,.3)*edge*.13;
      gl_FragColor=vec4(c,1.);}`));
  gl.linkProgram(prog);
  if (gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    silk.width = 420; silk.height = 280; gl.viewport(0, 0, 420, 280); gl.useProgram(prog);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const at = gl.getAttribLocation(prog, 'p'); gl.enableVertexAttribArray(at); gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0);
    gl.uniform2f(gl.getUniformLocation(prog, 'size'), 420, 280);
    const time = gl.getUniformLocation(prog, 't');
    fold = (t) => { gl.uniform1f(time, t); gl.drawArrays(gl.TRIANGLES, 0, 3); };
  }
  silk.addEventListener('webglcontextlost', () => { fold = null; });
}

// The lines part around the pointer, as if a finger ran through them.
const touch = { x: -999, y: -999, pull: 0 };
addEventListener('pointermove', (e) => { touch.x = e.clientX; touch.y = e.clientY; touch.pull = 1; }, { passive: true });

function paint(t) {
  let drawn = false;
  touch.pull *= 0.985;
  for (const s of sheets) {
    const box = s.el.getBoundingClientRect();
    if (box.bottom < 0 || box.top > innerHeight) continue;
    const { ctx, w, h } = s;
    ctx.clearRect(0, 0, w, h);
    if (fold && s.el.dataset.tone === 'dark') { if (!drawn) { fold(t); drawn = true; } ctx.globalAlpha = s.el.parentElement.className.includes('band') ? 0.4 : 1; ctx.drawImage(silk, 0, 0, w, h); ctx.globalAlpha = 1; } // the band has a photo behind it
    const px = touch.x - box.left, py = touch.y - box.top;
    ctx.lineWidth = 1;
    ctx.strokeStyle = `rgba(${s.ink},${s.alpha})`;
    ctx.beginPath();
    for (let i = 0; i < s.lines; i++) {
      for (let x = -10; x <= w + 10; x += 10) {
        const near = touch.pull * Math.exp(-((x - px) ** 2) / 26000);
        let y = h * s.y + Math.min(h, 900) * s.amp
          * Math.sin(x * 0.0042 + t * 0.22 + i * 0.075) * Math.cos(x * 0.0017 - t * 0.13 + i * 0.05);
        if (near > 0.02) y += near * 46 * Math.tanh((y - py) / 60);
        x < 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
      }
    }
    ctx.stroke();
    // Gold dust on the dark sections: each speck's path is worked out from its number, so nothing is stored.
    if (s.el.dataset.tone !== 'light') for (let i = 0; i < 34; i++) {
      const x = (w * ((i * 0.618) % 1) + Math.sin(t * 0.3 + i) * 26), y = h - ((t * (7 + i % 5 * 3) + i * 97) % (h + 20));
      ctx.fillStyle = `rgba(242,220,150,${0.16 + 0.34 * (0.5 + 0.5 * Math.sin(t * 1.1 + i * 2.3))})`;
      ctx.beginPath(); ctx.arc(x, y, 0.8 + i % 3 * 0.6, 0, 7); ctx.fill();
    }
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
  pause.textContent = on ? 'Pause' : 'Play';
  pause.setAttribute('aria-label', on ? 'Pause motion' : 'Play motion');
  if (on) film?.play().catch(() => {}); else film?.pause();
  if (start) requestAnimationFrame(frame);
}
pause.addEventListener('click', () => setMotion(!moving));
addEventListener('resize', () => { fit(); paint(clock); });
addEventListener('scroll', () => { if (!moving) paint(clock); }, { passive: true });
fit(); paint(0); setMotion(!calm.matches);

// ---- Entrances: each piece is revealed once, when it first comes into view ----
document.documentElement.classList.add('js');
const words = (el) => {
  let i = 0;
  const text = el.textContent.trim().split(/\s+/);
  el.replaceChildren(...text.flatMap((word) => {
    const outer = document.createElement('span'), inner = document.createElement('span');
    outer.className = 'w'; inner.textContent = word; inner.style.setProperty('--i', i++);
    outer.append(inner);
    return [outer, ' '];
  }));
  el.classList.add('split');
};
document.querySelectorAll('h1, main h2').forEach(words);
document.querySelectorAll('.vow li, .points li, .slip, .smart li:not(.ph), .match .row, .roads .top, .turn, .quiet li:not(.ph), .medal, .wide p, .stick p, ol li, .lede, .glasscard, .place p, details, .safe p, .safe li, .contact .wrap > div > p, address a, #enquiry, .first, .chapter h3, .chapter li, .know, .close p, .close .row, .band p, .band .row').forEach((el) => {
  el.classList.add('r');
  const kin = [...el.parentElement.children].filter((k) => k.tagName === el.tagName);
  el.style.setProperty('--d', Math.min(kin.indexOf(el), 5));
});
document.querySelectorAll('.panel').forEach((el, i) => el.style.setProperty('--d', i));
document.querySelectorAll('#nav a').forEach((el, i) => el.style.setProperty('--n', i));
const arrive = new IntersectionObserver((seen) => {
  for (const s of seen) if (s.isIntersecting) { s.target.classList.add('in'); arrive.unobserve(s.target); }
}, { rootMargin: '0px 0px -8% 0px' });
document.querySelectorAll('.split, .r, .ph, .panel').forEach((el) => arrive.observe(el));

// ---- Opening statement: words light up one by one as it scrolls past ----
const say = $('.say');
if (say) {
  const text = say.textContent.trim().split(/\s+/);
  say.replaceChildren(...text.flatMap((word, i) => {
    const s = document.createElement('span'), at = 18 + (i / text.length) * 34;
    s.textContent = word;
    s.style.setProperty('--from', `cover ${at}%`); s.style.setProperty('--to', `cover ${at + 5}%`);
    return [s, ' '];
  }));
}

// ---- Pointer: light follows it over photos and cards, buttons lean towards it ----
if (matchMedia('(hover: hover)').matches) {
  document.querySelectorAll('.ph, .panel, .glasscard').forEach((el) => el.addEventListener('pointermove', (e) => {
    const b = el.getBoundingClientRect();
    el.style.setProperty('--mx', `${e.clientX - b.left}px`); el.style.setProperty('--my', `${e.clientY - b.top}px`);
  }));
  if (!calm.matches) document.querySelectorAll('.btn').forEach((el) => {
    const lean = (x, y) => { el.style.setProperty('--tx', `${x}px`); el.style.setProperty('--ty', `${y}px`); };
    el.addEventListener('pointermove', (e) => {
      const b = el.getBoundingClientRect();
      lean(((e.clientX - b.left) / b.width - 0.5) * 12, ((e.clientY - b.top) / b.height - 0.5) * 8);
    });
    el.addEventListener('pointerleave', () => lean(0, 0));
  });
  // Cards and the medallion tip towards the pointer; a soft gold light follows it down the page.
  if (!calm.matches) {
    document.querySelectorAll('[data-tilt]').forEach((el) => {
      const tip = (x, y) => { el.style.setProperty('--rx', `${x}deg`); el.style.setProperty('--ry', `${y}deg`); };
      el.addEventListener('pointermove', (e) => {
        const b = el.getBoundingClientRect();
        el.style.setProperty('--mx', `${e.clientX - b.left}px`); el.style.setProperty('--my', `${e.clientY - b.top}px`);
        tip((0.5 - (e.clientY - b.top) / b.height) * 14, ((e.clientX - b.left) / b.width - 0.5) * 14);
      });
      el.addEventListener('pointerleave', () => tip(0, 0));
    });
    const glow = Object.assign(document.createElement('div'), { className: 'glow' });
    document.body.append(glow);
    addEventListener('pointermove', (e) => { glow.style.transform = `translate(${e.clientX}px,${e.clientY}px)`; }, { passive: true });
  }
}

// ---- Picture reel: swipes by hand, or with the two buttons ----
const reel = $('.reel');
if (reel) {
  const [back, next] = document.querySelectorAll('.arrows button'), bar = $('.track i');
  const step = () => reel.children[1].offsetLeft - reel.children[0].offsetLeft;
  const mark = () => {
    const room = reel.scrollWidth - reel.clientWidth, at = room > 0 ? reel.scrollLeft / room : 0;
    bar.style.transform = `scaleX(${0.2 + 0.8 * at})`; back.disabled = at < 0.01; next.disabled = at > 0.99;
  };
  back.addEventListener('click', () => reel.scrollBy({ left: -step(), behavior: calm.matches ? 'auto' : 'smooth' }));
  next.addEventListener('click', () => reel.scrollBy({ left: step(), behavior: calm.matches ? 'auto' : 'smooth' }));
  reel.addEventListener('scroll', mark, { passive: true }); addEventListener('resize', mark); mark();
}

// ---- Phone menu ----
const menu = $('.menu'), nav = $('#nav');
const setMenu = (open) => { nav.classList.toggle('open', open); menu.setAttribute('aria-expanded', open); menu.textContent = open ? 'Close' : 'Menu'; };
menu.addEventListener('click', () => setMenu(!nav.classList.contains('open')));
nav.addEventListener('click', (e) => { if (e.target.closest('a')) setMenu(false); });
addEventListener('keydown', (e) => { if (e.key === 'Escape') setMenu(false); });

// ---- Leave site: replaces this page, so Back does not return to it ----
$('#leave').addEventListener('click', () => location.replace('https://www.google.com/'));

// ---- Chapter list: marks the part being read ----
const toc = [...document.querySelectorAll('.toc a')];
if (toc.length) {
  const spy = new IntersectionObserver((seen) => {
    for (const s of seen) if (s.isIntersecting) toc.forEach((a) => a.classList.toggle('here', a.hash === `#${s.target.id}`));
  }, { rootMargin: '-30% 0px -60% 0px' });
  document.querySelectorAll('.chapter').forEach((el) => spy.observe(el));
}

// ---- Closure notice: fills every .closed on the page and removes itself after the last day ----
// The days themselves are blocked in hours.mjs (CLOSED). Change both together.
const CLOSURE = { until: '2027-01-01', text: 'Our office is closed from 21 December to 1 January.' };
if (new Date().toLocaleDateString('en-CA', { timeZone: 'Africa/Johannesburg' }) <= CLOSURE.until) {
  document.querySelectorAll('.closed').forEach((el) => { el.textContent = CLOSURE.text; });
}

// ---- Messages: hands a drafted message to the visitor's own WhatsApp or email app ----
// The request is also saved in the members' desk (desk/api.php), and the note under each form says so.
// The "Label: value" lines are read back there (desk/enquiries.mjs). Change both together.
// Each kind of request has its own mailbox. The desk knows the same three (desk/mailboxes.mjs).
const mailbox = (kind, topic) => `${kind === 'booking' ? 'bookings' : /claim/i.test(topic) ? 'claims' : 'enquiries'}@bbm.africa`;
function handOver(kind, d, extra, byEmail, note) {
  const ref = `BBM-${new Date().toISOString().slice(2, 10).replaceAll('-', '')}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
  const ask = kind === 'booking' ? 'Please confirm this time.' : 'Please contact me about the next step.';
  const lines = [`Website ${kind} ${ref}`, `Name: ${d.name}`, `Phone: ${d.phone}`, ...['email', 'firm', 'area'].filter((k) => d[k]).map((k) => `${{ email: 'Email', firm: 'Firm', area: 'Court or area' }[k]}: ${d[k]}`), ...(d.want ? [`Request: ${d.want}`] : []), `Help needed: ${d.topic}`, ...extra, `Safest way to reach me: ${d.safe}`, '', ask].join('\n'), text = encodeURIComponent(lines);
  if (byEmail) location.href = `mailto:${mailbox(kind, d.topic)}?subject=${encodeURIComponent(`Website ${kind} ${ref}: ${d.topic}`)}&body=${text}`;
  else open(`https://wa.me/27837627112?text=${text}`, '_blank', 'noopener');
  note.textContent = `Your reference is ${ref}. ${byEmail ? 'Your email app' : 'WhatsApp'} should now be open: press send there to reach us${byEmail ? ` at ${mailbox(kind, d.topic)}` : ''}.${kind === 'booking' ? ' Your time is booked once we reply to confirm it.' : ''} If it is not open, call 083 762 7112.`;
  // Only from the published website: a test on this computer must not reach the firm's desk.
  const own = location.hostname.endsWith('bbm.africa');
  if (own || location.hostname.endsWith('github.io')) fetch(`${own ? '' : 'https://bbm.africa'}/desk/api.php?do=request&via=${byEmail ? 'email' : 'whatsapp'}`, { method: 'POST', mode: own ? 'same-origin' : 'no-cors', credentials: 'omit', keepalive: true, headers: { 'Content-Type': 'text/plain' }, body: lines })
    .then((r) => { if (r.ok) note.textContent += ' We have also saved your request.'; }).catch(() => {});
}

// Smooth scrolling waits for the page to load: switched on earlier, it cancels the jump to a linked section.
addEventListener('load', () => setTimeout(() => document.documentElement.classList.add('smooth'), 300));
