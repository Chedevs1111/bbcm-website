/**
 * Makes a PDF from the same blocks as the page and the Word file (documents.mjs). A4, in Times, and court papers in Helvetica. Every PDF reader has both built in.
 * Letters outside the Western set, such as the Venda t with a mark below, are drawn as the plain letter with its mark added.
 */
import { DOCUMENTS, blocksOf } from './documents.mjs';

// Width of each letter from code 32 to 255, in thousandths of the type size.
const PLAIN = [250,333,408,500,500,833,778,180,333,333,500,564,250,333,250,278,500,500,500,500,500,500,500,500,500,500,278,278,564,564,564,444,921,722,667,667,722,611,556,722,722,333,389,722,611,889,722,722,556,722,667,556,611,722,722,944,722,722,611,333,278,333,469,500,333,444,500,444,500,444,333,500,500,278,278,500,278,778,500,500,500,500,333,389,278,500,500,722,500,500,444,480,200,480,541,778,500,0,333,500,444,1000,500,500,333,1000,556,333,889,0,611,0,0,333,333,444,444,350,500,1000,333,980,389,333,722,0,444,722,250,333,500,500,500,500,200,500,333,760,276,500,564,333,760,500,400,549,300,300,333,576,453,333,333,300,310,500,750,750,750,444,722,722,722,722,722,722,889,667,611,611,611,611,333,333,333,333,722,722,722,722,722,722,722,564,722,722,722,722,722,722,556,500,444,444,444,444,444,444,667,444,444,444,444,444,278,278,278,278,500,500,500,500,500,500,500,549,500,500,500,500,500,500,500,500];
const BOLD = [250,333,555,500,500,1000,833,278,333,333,500,570,250,333,250,278,500,500,500,500,500,500,500,500,500,500,333,333,570,570,570,500,930,722,667,722,722,667,611,778,778,389,500,778,667,944,722,778,611,778,722,556,667,722,722,1000,722,722,667,333,278,333,581,500,333,500,556,444,556,444,333,500,556,278,333,556,278,833,556,500,556,556,444,389,333,556,500,722,500,500,444,394,220,394,520,778,500,0,333,500,500,1000,500,500,333,1000,556,333,1000,0,667,0,0,333,333,500,500,350,500,1000,333,1000,389,333,722,0,444,722,250,333,500,500,500,500,220,500,333,747,300,500,570,333,747,500,400,549,300,300,333,576,540,333,333,300,330,500,750,750,750,500,722,722,722,722,722,722,1000,722,667,667,667,667,389,389,389,389,722,722,778,778,778,778,778,570,778,722,722,722,722,722,611,556,500,500,500,500,500,500,722,444,444,444,444,444,278,278,278,278,500,556,500,500,500,500,500,549,500,556,556,556,556,500,556,500];
const COURT = [278,278,355,556,556,889,667,191,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,278,278,584,584,584,556,1015,667,667,722,722,667,611,778,722,278,500,667,556,833,722,778,667,778,722,667,611,722,667,944,667,667,611,278,278,278,469,556,333,556,556,500,556,556,278,556,556,222,222,500,222,833,556,556,556,556,333,500,278,556,500,722,500,500,500,334,260,334,584,0,556,0,222,556,333,1000,556,556,333,1000,667,333,1000,0,611,0,0,222,222,333,333,350,556,1000,333,1000,500,333,944,0,500,667,278,333,556,556,556,556,260,556,333,737,370,556,584,333,737,552,400,549,333,333,333,576,537,333,333,333,365,556,834,834,834,611,667,667,667,667,667,667,1000,722,667,667,667,667,278,278,278,278,722,722,778,778,778,778,778,584,778,722,722,722,722,667,667,611,556,556,556,556,556,556,889,500,556,556,556,556,278,278,278,278,556,556,556,556,556,556,556,549,611,556,556,556,556,500,556,500]; // Helvetica, the same widths as Arial
const COURT_BOLD = [278,333,474,556,556,889,722,238,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,333,333,584,584,584,611,975,722,722,722,722,667,611,778,722,278,556,722,611,833,722,778,667,778,722,667,611,722,667,944,667,667,611,333,278,333,584,556,333,556,611,556,611,556,333,611,611,278,278,556,278,889,611,611,611,611,389,556,333,611,556,778,556,556,500,389,280,389,584,0,556,0,278,556,500,1000,556,556,333,1000,667,333,1000,0,611,0,0,278,278,500,500,350,556,1000,333,1000,556,333,944,0,500,667,278,333,556,556,556,556,280,556,333,737,370,556,584,333,737,552,400,549,333,333,333,576,556,333,333,333,365,556,834,834,834,611,722,722,722,722,722,722,1000,722,667,667,667,667,278,278,278,278,722,722,778,778,778,778,778,584,778,722,722,722,722,667,667,611,556,556,556,556,556,556,889,556,556,556,556,556,278,278,278,278,611,611,611,611,611,611,611,549,611,611,611,611,611,556,611,556];
const HIGH = '\u20ac\0\u201a\u0192\u201e\u2026\u2020\u2021\u02c6\u2030\u0160\u2039\u0152\0\u017d\0\0\u2018\u2019\u201c\u201d\u2022\u2013\u2014\u02dc\u2122\u0161\u203a\u0153\0\u017e\u0178'; // codes 128 to 159
const BELOW = { '\u032d': '\u02c6', '\u0323': '.' }, ABOVE = { '\u0307': '.', '\u0302': '\u02c6', '\u030c': '\u02c6', '\u0303': '\u02dc' };
const code = (c) => { const n = c.charCodeAt(0); if (n >= 32 && n < 127 || n >= 160 && n < 256) return n; const h = c === '\0' ? -1 : HIGH.indexOf(c); return h < 0 ? 0 : 128 + h; };
/** Text → [{ c: letter code, b: bold, w: width, mark: { c, up } }]. \u0002 and \u0003 start and end bold words. */
const letters = (text, bold = false, [plain, heavy] = [PLAIN, BOLD]) => { let on = false; return [...String(text).normalize('NFC').replace(/\u2610/g, '[  ]').replace(/[^\S\u00a0]/g, ' ')].flatMap((c) => {
  if (c === '\u0002' || c === '\u0003') { on = c === '\u0002'; return []; }
  const b = bold || on, one = (k, mark) => [{ c: k, b, w: (b ? heavy : plain)[k - 32], mark }];
  if (code(c)) return one(code(c));
  const [base, ...marks] = c.normalize('NFD'), m = marks.find((x) => BELOW[x] || ABOVE[x]);
  if (!code(base)) return base.match(/\p{M}|\p{Cf}/u) ? [] : one(63);
  return one(code(base), m && { c: code(BELOW[m] ?? ABOVE[m]), w: (b ? heavy : plain)[code(BELOW[m] ?? ABOVE[m]) - 32], up: !BELOW[m] });
}); };
const wide = (ls, size) => ls.reduce((n, l) => n + l.w, 0) * size / 1000;

/** Splits letters into lines that fit. A word longer than a whole line is broken. */
function wrap(all, width, size) {
  const out = [], words = [[]]; let line = [], gap = null;
  for (const l of all) if (l.c === 32) { if (words.at(-1).length) words.push([]); gap = l; } else words.at(-1).push(l);
  if (!words.at(-1).length && words.length > 1) words.pop();
  for (const w of words) {
    const joined = line.length ? [...line, gap, ...w] : w;
    if (wide(joined, size) <= width) { line = joined; continue; }
    if (line.length) out.push(line);
    line = [];
    for (const l of w) { if (wide([...line, l], size) > width) { out.push(line); line = []; } line.push(l); }
  }
  return [...out, line];
}

const W = 595.28, H = 841.89, SIDE = 72, TOP = 65, END = 68, FULL = W - 2 * SIDE, n = (x) => Number(x.toFixed(2));

/** ids, details and today's date → { name, title, type, bytes } */
export function makePdf(ids, given, today) {
  const list = [ids].flat(), pages = [], court = DOCUMENTS.find((d) => d.id === list[0]).group === 'Court papers', face = court ? [COURT, COURT_BOLD] : [PLAIN, BOLD], base = court ? 12 : 11, tall = court ? 1.5 : 1.4; let page, y;
  const turn = () => { page = court ? [`0 0 0 RG 1 w 24 24 ${n(W - 48)} ${n(H - 48)} re S`] : []; page.start = page.length; pages.push(page); y = H - TOP; };
  const room = (h) => { if (y - h < END) turn(); };
  /** loose: extra width for each space, so that a line fills the page. */
  const put = (ls, x, at, size, color = '0 0 0', loose = 0) => {
    const hex = (cs) => cs.map((c) => c.toString(16).padStart(2, '0')).join(''), far = (part) => wide(part, size) + part.filter((l) => l.c === 32).length * loose, print = (cs, b, left, up) => page.push(`BT /${b ? 'B' : 'R'} ${size} Tf ${n(loose)} Tw ${color} rg ${n(left)} ${n(up)} Td <${hex(cs)}> Tj ET`);
    for (let i = 0; i < ls.length;) { let j = i; while (j < ls.length && ls[j].b === ls[i].b) j++; print(ls.slice(i, j).map((l) => l.c), ls[i].b, x + far(ls.slice(0, i)), at); i = j; }
    ls.forEach(({ mark, w, b }, i) => { if (mark) print([mark.c], b, x + far(ls.slice(0, i)) + (w - mark.w) * size / 2000, at + size * (mark.up ? (mark.c === 46 ? 0.55 : 0.02) : mark.c === 46 ? -0.2 : -0.72)); });
  };
  const rule = (x1, y1, x2, y2, color = '0 0 0', w = 0.6) => page.push(`${color} RG ${w} w ${n(x1)} ${n(y1)} m ${n(x2)} ${n(y2)} l S`);
  const text = (t, { size = base, bold, left = 0, align, color, before = 0, after = 8, hang = 0, keep = 0, under } = {}) => {
    const lead = size * tall, lines = wrap(letters(t, bold, face), FULL - left - hang, size);
    if (pages.at(-1).length > page.start) y -= before;
    room(lead * Math.min(lines.length, 2) + keep);
    lines.forEach((l, i) => { room(lead); y -= lead; const free = FULL - left - wide(l, size), spaces = l.filter((x) => x.c === 32).length, x = SIDE + left + (align === 'center' ? free / 2 : align === 'right' ? free : i ? hang : 0);
      put(l, x, y + size * 0.3, size, color, align === 'full' && court && spaces && i < lines.length - 1 ? free / spaces : 0); if (under) rule(x, y + size * 0.3 - 2, x + wide(l, size), y + size * 0.3 - 2); });
    y -= after;
  };
  const grid = (cols, rows, boldAt) => {
    const lead = base * 1.4;
    for (const [r, cells] of rows.entries()) {
      const split = cells.map((c, i) => wrap(letters(c, boldAt(r, i), face), cols[i] - 14, base)), h = Math.max(...split.map((l) => l.length)) * lead + 9;
      room(h);
      let x = SIDE;
      split.forEach((lines, i) => { lines.forEach((l, k) => put(l, x + 7, y - base - 4 - k * lead, base)); page.push(`0.56 0.56 0.56 RG 0.5 w ${n(x)} ${n(y - h)} ${n(cols[i])} ${n(h)} re S`); x += cols[i]; });
      y -= h;
    }
    y -= 14;
  };
  const DRAW = {
    p: (t) => text(t, { align: 'full', keep: /^SIGNED at/.test(t) ? 130 : /^DATED at/.test(t) ? 150 : /^_{20}|:\u0003?$/.test(t) ? 28 : 0 }), sub: (t) => text(t, { align: 'full', left: 36 }), s: (t) => text(t, { bold: true, under: true, before: 12, after: 6, keep: /^SIGNATURES/i.test(t) ? 200 : 72 }),
    two: (sides) => { const lead = base * 1.4, wide2 = FULL / 2 - 14, cols = sides.map((side) => side.flatMap((t) => wrap(letters(t, false, face), wide2, base))), h = Math.max(...cols.map((c) => c.length)) * lead; y -= 26; room(h); cols.forEach((c, i) => c.forEach((l, k) => put(l, SIDE + i * FULL / 2, y - base - k * lead, base))); y -= h + 10; }, li: (t) => text(`\u2610 ${t}`, { hang: 18, after: 4 }), gap: () => { y -= 22; },
    h: (t) => text(t, { size: 12, bold: true, before: 10, after: 5, keep: 34 }), big: (t) => text(t, { size: 20, color: '0.06 0.12 0.24', after: 10 }),
    c: (t) => text(t, { size: 12, bold: true, align: 'center', after: 2 }), r: (t) => text(t, { bold: true, align: 'right', before: 12, after: 12 }),
    draft: (t) => text(t, { size: 9, bold: true, color: '0.61 0.11 0.11', after: 12 }),
    title: (t) => { y -= 12; room(60); rule(SIDE, y, W - SIDE, y); y -= 5; text(t, { size: 13, bold: true, align: 'center', after: 5 }); rule(SIDE, y, W - SIDE, y); y -= 16; },
    brand: (t) => { text('BBM LEGAL', { size: 13, bold: true, color: '0.54 0.42 0.07', after: 1 }); text(`083 762 7112   |   enquiries@bbm.africa   |   ${t}`, { size: 9, color: '0.36 0.4 0.47', after: 3 }); rule(SIDE, y, W - SIDE, y, '0.79 0.64 0.15', 1); y -= 18; },
    pair: ([a, b]) => { const lead = base * 1.4, right = letters(b, true, face), rw = wide(right, base), lines = wrap(letters(a, true, face), FULL - rw - 24, base); room(lead * lines.length + 6); lines.forEach((l, i) => put(l, SIDE, y - base - i * lead, base)); put(right, W - SIDE - rw, y - base, base); y -= lead * lines.length + 6; },
    rows: (rows) => grid([170, FULL - 170], rows, (r, i) => i === 0), table: (rows) => grid([50, FULL - 120, 70], rows, (r) => r === 0),
  };
  for (const id of list) { turn(); for (const b of blocksOf(id, given, today)) { const [k, v] = Object.entries(b)[0]; DRAW[k](v); } }
  pages.forEach((p, i) => { page = p; const l = letters(String(i + 1), false, face); put(l, (W - wide(l, 9)) / 2, 36, 9); });

  const title = list.length > 1 ? 'Divorce papers' : DOCUMENTS.find((d) => d.id === list[0]).title;
  const font = (name, widths) => `<< /Type /Font /Subtype /Type1 /BaseFont /${name} /Encoding /WinAnsiEncoding /FirstChar 32 /LastChar 255 /Widths [${widths.join(' ')}] >>`;
  const objects = ['<< /Type /Catalog /Pages 2 0 R >>', `<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_, i) => `${6 + i * 2} 0 R`).join(' ')}] >>`, font(court ? 'Helvetica' : 'Times-Roman', face[0]), font(court ? 'Helvetica-Bold' : 'Times-Bold', face[1]), `<< /Title (${title.replace(/[()\\]/g, '\\$&')}) /Producer (BBM Legal) >>`,
    ...pages.flatMap((p, i) => { const s = p.join('\n'); return [`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Resources << /Font << /R 3 0 R /B 4 0 R >> >> /Contents ${7 + i * 2} 0 R >>`, `<< /Length ${s.length} >>\nstream\n${s}\nendstream`]; })];
  let file = '%PDF-1.4\n'; const at = objects.map((o, i) => { const here = file.length; file += `${i + 1} 0 obj\n${o}\nendobj\n`; return here; }), table = file.length;
  file += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${at.map((a) => `${String(a).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size ${objects.length + 1} /Root 1 0 R /Info 5 0 R >>\nstartxref\n${table}\n%%EOF\n`;
  return { name: `BBM-${list.length > 1 ? 'divorce-papers' : list[0]}-${today}.pdf`, title, type: 'application/pdf', bytes: new TextEncoder().encode(file) }; // all of it is ASCII, so one letter is one byte
}
