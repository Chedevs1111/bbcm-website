/**
 * Makes a PDF from the same blocks as the page and the Word file (documents.mjs). A4, in Times, which every PDF reader has built in.
 * Letters outside the Western set, such as the Venda t with a mark below, are drawn as the plain letter with its mark added.
 */
import { DOCUMENTS, blocksOf } from './documents.mjs';

// Width of each letter from code 32 to 255, in thousandths of the type size.
const PLAIN = [250,333,408,500,500,833,778,180,333,333,500,564,250,333,250,278,500,500,500,500,500,500,500,500,500,500,278,278,564,564,564,444,921,722,667,667,722,611,556,722,722,333,389,722,611,889,722,722,556,722,667,556,611,722,722,944,722,722,611,333,278,333,469,500,333,444,500,444,500,444,333,500,500,278,278,500,278,778,500,500,500,500,333,389,278,500,500,722,500,500,444,480,200,480,541,778,500,0,333,500,444,1000,500,500,333,1000,556,333,889,0,611,0,0,333,333,444,444,350,500,1000,333,980,389,333,722,0,444,722,250,333,500,500,500,500,200,500,333,760,276,500,564,333,760,500,400,549,300,300,333,576,453,333,333,300,310,500,750,750,750,444,722,722,722,722,722,722,889,667,611,611,611,611,333,333,333,333,722,722,722,722,722,722,722,564,722,722,722,722,722,722,556,500,444,444,444,444,444,444,667,444,444,444,444,444,278,278,278,278,500,500,500,500,500,500,500,549,500,500,500,500,500,500,500,500];
const BOLD = [250,333,555,500,500,1000,833,278,333,333,500,570,250,333,250,278,500,500,500,500,500,500,500,500,500,500,333,333,570,570,570,500,930,722,667,722,722,667,611,778,778,389,500,778,667,944,722,778,611,778,722,556,667,722,722,1000,722,722,667,333,278,333,581,500,333,500,556,444,556,444,333,500,556,278,333,556,278,833,556,500,556,556,444,389,333,556,500,722,500,500,444,394,220,394,520,778,500,0,333,500,500,1000,500,500,333,1000,556,333,1000,0,667,0,0,333,333,500,500,350,500,1000,333,1000,389,333,722,0,444,722,250,333,500,500,500,500,220,500,333,747,300,500,570,333,747,500,400,549,300,300,333,576,540,333,333,300,330,500,750,750,750,500,722,722,722,722,722,722,1000,722,667,667,667,667,389,389,389,389,722,722,778,778,778,778,778,570,778,722,722,722,722,722,611,556,500,500,500,500,500,500,722,444,444,444,444,444,278,278,278,278,500,556,500,500,500,500,500,549,500,556,556,556,556,500,556,500];
const HIGH = '\u20ac\0\u201a\u0192\u201e\u2026\u2020\u2021\u02c6\u2030\u0160\u2039\u0152\0\u017d\0\0\u2018\u2019\u201c\u201d\u2022\u2013\u2014\u02dc\u2122\u0161\u203a\u0153\0\u017e\u0178'; // codes 128 to 159
const BELOW = { '\u032d': '\u02c6', '\u0323': '.' }, ABOVE = { '\u0307': '.', '\u0302': '\u02c6', '\u030c': '\u02c6', '\u0303': '\u02dc' };
const code = (c) => { const n = c.charCodeAt(0); if (n >= 32 && n < 127 || n >= 160 && n < 256) return n; const h = c === '\0' ? -1 : HIGH.indexOf(c); return h < 0 ? 0 : 128 + h; };
/** Text → [{ c: letter code, mark: { c, up } }]. */
const letters = (text) => [...String(text).normalize('NFC').replace(/\u2610/g, '[  ]').replace(/\s/g, ' ')].flatMap((c) => {
  if (code(c)) return [{ c: code(c) }];
  const [base, ...marks] = c.normalize('NFD'), m = marks.find((x) => BELOW[x] || ABOVE[x]);
  if (!code(base)) return base.match(/\p{M}|\p{Cf}/u) ? [] : [{ c: 63 }];
  return [{ c: code(base), mark: m && { c: code(BELOW[m] ?? ABOVE[m]), up: !BELOW[m] } }];
});
const wide = (ls, size, bold) => ls.reduce((n, l) => n + (bold ? BOLD : PLAIN)[l.c - 32], 0) * size / 1000;

/** Splits text into lines that fit. A word longer than a whole line is broken. */
function wrap(text, width, size, bold) {
  const out = []; let line = [];
  for (const w of String(text).split(/ +/).map(letters)) {
    const joined = line.length ? [...line, { c: 32 }, ...w] : w;
    if (wide(joined, size, bold) <= width) { line = joined; continue; }
    if (line.length) out.push(line);
    line = [];
    for (const l of w) { if (wide([...line, l], size, bold) > width) { out.push(line); line = []; } line.push(l); }
  }
  return [...out, line];
}

const W = 595.28, H = 841.89, SIDE = 72, TOP = 65, END = 68, FULL = W - 2 * SIDE, n = (x) => Number(x.toFixed(2));

/** ids, details and today's date → { name, title, type, bytes } */
export function makePdf(ids, given, today) {
  const list = [ids].flat(), pages = []; let page, y;
  const turn = () => { page = []; pages.push(page); y = H - TOP; };
  const room = (h) => { if (y - h < END) turn(); };
  const put = (ls, x, at, size, bold, color = '0 0 0') => {
    const hex = (cs) => cs.map((c) => c.toString(16).padStart(2, '0')).join('');
    page.push(`BT /${bold ? 'B' : 'R'} ${size} Tf ${color} rg ${n(x)} ${n(at)} Td <${hex(ls.map((l) => l.c))}> Tj ET`);
    ls.forEach((l, i) => { if (l.mark) { const w = wide([l], size, bold), mw = wide([l.mark], size, bold); page.push(`BT /${bold ? 'B' : 'R'} ${size} Tf ${color} rg ${n(x + wide(ls.slice(0, i), size, bold) + (w - mw) / 2)} ${n(at + size * (l.mark.up ? (l.mark.c === 46 ? 0.55 : 0.02) : l.mark.c === 46 ? -0.2 : -0.72))} Td <${hex([l.mark.c])}> Tj ET`); } });
  };
  const rule = (x1, y1, x2, y2, color = '0 0 0', w = 0.6) => page.push(`${color} RG ${w} w ${n(x1)} ${n(y1)} m ${n(x2)} ${n(y2)} l S`);
  const text = (t, { size = 11, bold, left = 0, align, color, before = 0, after = 8, hang = 0, keep = 0 } = {}) => {
    const lead = size * 1.4, lines = wrap(t, FULL - left - hang, size, bold);
    if (pages.at(-1).length) y -= before;
    room(lead * Math.min(lines.length, 2) + keep);
    lines.forEach((l, i) => { room(lead); y -= lead; const free = FULL - left - wide(l, size, bold); put(l, SIDE + left + (align === 'center' ? free / 2 : align === 'right' ? free : i ? hang : 0), y + size * 0.3, size, bold, color); });
    y -= after;
  };
  const grid = (cols, rows, boldAt) => {
    for (const [r, cells] of rows.entries()) {
      const split = cells.map((c, i) => wrap(c, cols[i] - 14, 11, boldAt(r, i))), h = Math.max(...split.map((l) => l.length)) * 15.4 + 9;
      room(h);
      let x = SIDE;
      split.forEach((lines, i) => { lines.forEach((l, k) => put(l, x + 7, y - 15 - k * 15.4, 11, boldAt(r, i))); page.push(`0.56 0.56 0.56 RG 0.5 w ${n(x)} ${n(y - h)} ${n(cols[i])} ${n(h)} re S`); x += cols[i]; });
      y -= h;
    }
    y -= 14;
  };
  const DRAW = {
    p: (t) => text(t, { keep: /^_{20}/.test(t) ? 28 : 0 }), sub: (t) => text(t, { left: 36 }), li: (t) => text(`\u2610 ${t}`, { hang: 18, after: 4 }), gap: () => { y -= 22; },
    h: (t) => text(t, { size: 12, bold: true, before: 10, after: 5, keep: 34 }), big: (t) => text(t, { size: 20, color: '0.06 0.12 0.24', after: 10 }),
    c: (t) => text(t, { size: 12, bold: true, align: 'center', after: 2 }), r: (t) => text(t, { bold: true, align: 'right', before: 12, after: 12 }),
    draft: (t) => text(t, { size: 9, bold: true, color: '0.61 0.11 0.11', after: 12 }),
    title: (t) => { y -= 12; room(60); rule(SIDE, y, W - SIDE, y); y -= 5; text(t, { size: 13, bold: true, align: 'center', after: 5 }); rule(SIDE, y, W - SIDE, y); y -= 16; },
    brand: (t) => { text('BBM LEGAL', { size: 13, bold: true, color: '0.54 0.42 0.07', after: 1 }); text(`083 762 7112   |   enquiries@bbm.africa   |   ${t}`, { size: 9, color: '0.36 0.4 0.47', after: 3 }); rule(SIDE, y, W - SIDE, y, '0.79 0.64 0.15', 1); y -= 18; },
    pair: ([a, b]) => { const right = letters(b), rw = wide(right, 11, true), lines = wrap(a, FULL - rw - 24, 11, true); room(15.4 * lines.length + 6); lines.forEach((l, i) => put(l, SIDE, y - 11 - i * 15.4, 11, true)); put(right, W - SIDE - rw, y - 11, 11, true); y -= 15.4 * lines.length + 6; },
    rows: (rows) => grid([170, FULL - 170], rows, (r, i) => i === 0), table: (rows) => grid([50, FULL - 120, 70], rows, (r) => r === 0),
  };
  for (const id of list) { turn(); for (const b of blocksOf(id, given, today)) { const [k, v] = Object.entries(b)[0]; DRAW[k](v); } }
  pages.forEach((p, i) => { page = p; const l = letters(String(i + 1)); put(l, (W - wide(l, 9)) / 2, 36, 9); });

  const title = list.length > 1 ? 'Divorce papers' : DOCUMENTS.find((d) => d.id === list[0]).title;
  const font = (name, widths) => `<< /Type /Font /Subtype /Type1 /BaseFont /${name} /Encoding /WinAnsiEncoding /FirstChar 32 /LastChar 255 /Widths [${widths.join(' ')}] >>`;
  const objects = ['<< /Type /Catalog /Pages 2 0 R >>', `<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_, i) => `${6 + i * 2} 0 R`).join(' ')}] >>`, font('Times-Roman', PLAIN), font('Times-Bold', BOLD), `<< /Title (${title.replace(/[()\\]/g, '\\$&')}) /Producer (BBM Legal) >>`,
    ...pages.flatMap((p, i) => { const s = p.join('\n'); return [`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Resources << /Font << /R 3 0 R /B 4 0 R >> >> /Contents ${7 + i * 2} 0 R >>`, `<< /Length ${s.length} >>\nstream\n${s}\nendstream`]; })];
  let file = '%PDF-1.4\n'; const at = objects.map((o, i) => { const here = file.length; file += `${i + 1} 0 obj\n${o}\nendobj\n`; return here; }), table = file.length;
  file += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${at.map((a) => `${String(a).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size ${objects.length + 1} /Root 1 0 R /Info 5 0 R >>\nstartxref\n${table}\n%%EOF\n`;
  return { name: `BBM-${list.length > 1 ? 'divorce-papers' : list[0]}-${today}.pdf`, title, type: 'application/pdf', bytes: new TextEncoder().encode(file) }; // all of it is ASCII, so one letter is one byte
}
