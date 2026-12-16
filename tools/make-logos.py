"""Draw the six BBCM Legal logo variations as SVG, with all lettering outlined."""
import math, pathlib
from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen

F = '/System/Library/Fonts/Supplemental/Georgia'
FONTS = {'b': TTFont(F + ' Bold.ttf'), 'r': TTFont(F + '.ttf')}
NAVY, GOLD = '#0f172a', '#c9a227'
OUT = pathlib.Path(__file__).resolve().parent.parent / 'logos'
DEFS = ('<defs><linearGradient id="g" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="200" y2="200">'
        '<stop offset="0" stop-color="#f2dc96"/><stop offset=".3" stop-color="#e3c04b"/>'
        '<stop offset=".62" stop-color="#b8901f"/><stop offset="1" stop-color="#e3c04b"/></linearGradient>'
        '<linearGradient id="n" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1a2740"/>'
        '<stop offset="1" stop-color="#0b1222"/></linearGradient></defs>')


def width(s, size, font='b', track=0):
    f = FONTS[font]; k = size / f['head'].unitsPerEm; cmap = f.getBestCmap()
    return sum(f['hmtx'][cmap[ord(c)]][0] * k + track for c in s) - track


def text(s, x, y, size, fill, font='b', track=0, anchor='start'):
    f = FONTS[font]; k = size / f['head'].unitsPerEm; cmap = f.getBestCmap(); gs = f.getGlyphSet()
    if anchor == 'middle':
        x -= width(s, size, font, track) / 2
    pen = SVGPathPen(gs, ntos=lambda v: f'{v:.1f}'.rstrip('0').rstrip('.'))
    for c in s:
        g = cmap[ord(c)]
        gs[g].draw(TransformPen(pen, (k, 0, 0, -k, x, y)))
        x += f['hmtx'][g][0] * k + track
    return f'<path d="{pen.getCommands()}" fill="{fill}"/>'


def ring_text(s, cx, cy, r, size, fill, centre, flip=False, track=3):
    """Letters set one by one around a circle; centre is the angle of the middle letter."""
    f = FONTS['b']; k = size / f['head'].unitsPerEm; cmap = f.getBestCmap(); gs = f.getGlyphSet()
    total = width(s, size, 'b', track); pos = -total / 2; out = []
    for c in s:
        g = cmap[ord(c)]; w = f['hmtx'][g][0] * k; mid = pos + w / 2
        a = centre + (-1 if flip else 1) * mid / r
        px, py = cx + r * math.cos(a), cy + r * math.sin(a)
        rot = a - math.pi / 2 if flip else a + math.pi / 2
        co, si = math.cos(rot), math.sin(rot)
        pen = SVGPathPen(gs, ntos=lambda v: f'{v:.1f}')
        gs[g].draw(TransformPen(pen, (k * co, k * si, k * si, -k * co, px - w / 2 * co, py - w / 2 * si)))
        out.append(pen.getCommands()); pos += w + track
    return f'<path d="{"".join(out)}" fill="{fill}"/>'


def scales(cx, top, s, stroke, sw=5):
    """Balance: post, beam, two hung pans, base. s scales a 100-unit drawing."""
    p = lambda x, y: f'{cx + x * s:.1f} {top + y * s:.1f}'
    pan = lambda x: (f'M{p(x, 18)}L{p(x - 16, 54)}M{p(x, 18)}L{p(x + 16, 54)}'
                     f'M{p(x - 19, 54)}Q{p(x, 76)} {p(x + 19, 54)}Z')
    return (f'<path d="M{p(0, 4)}V{top + 94 * s:.1f}M{p(-36, 18)}Q{p(0, 8)} {p(36, 18)}M{p(-20, 95)}H{cx + 20 * s:.1f}'
            f'{pan(-36)}{pan(36)}" fill="none" stroke="{stroke}" stroke-width="{sw}" stroke-linecap="round" '
            f'stroke-linejoin="round"/><circle cx="{cx}" cy="{top + 3 * s:.1f}" r="{5 * s:.1f}" fill="{stroke}"/>')


# --- the six marks, each drawn in a 200 x 200 box ---------------------------------
def pillars():
    cols = ''.join(f'<path d="M{x} 78h24v7h-4v66h4v8h-24v-8h4v-66h-4z"/>' for x in (34, 70, 106, 142))
    return (f'<g fill="url(#g)"><path d="M100 22 184 62v9H16v-9zM100 36 48 61h104z" fill-rule="evenodd"/>'
            f'{cols}<path d="M22 164h156v9H22zM12 177h176v10H12z"/></g>')


def shield():
    return ('<path d="M100 10 178 36v62c0 46-32 76-78 94-46-18-78-48-78-94V36z" fill="url(#n)" stroke="url(#g)" '
            'stroke-width="7" stroke-linejoin="round"/>' + scales(100, 46, 1.05, '#e3c04b', 5))


def tile():
    cells = [('B', 62, 86), ('B', 138, 86), ('C', 62, 154), ('M', 138, 154)]
    return ('<rect x="8" y="8" width="184" height="184" rx="34" fill="url(#n)"/>'
            '<rect x="17" y="17" width="166" height="166" rx="27" fill="none" stroke="url(#g)" stroke-width="2.5"/>'
            '<path d="M100 38v124M38 100h124" stroke="#c9a227" stroke-width="2" opacity=".7"/>'
            + ''.join(text(c, x, y, 54, 'url(#g)', anchor='middle') for c, x, y in cells))


def seal():
    return ('<circle cx="100" cy="100" r="94" fill="url(#n)"/><circle cx="100" cy="100" r="91" fill="none" '
            'stroke="url(#g)" stroke-width="5"/><circle cx="100" cy="100" r="58" fill="none" stroke="#c9a227" stroke-width="2"/>'
            + ring_text('BBCM LEGAL', 100, 100, 67, 19, '#f2dc96', -math.pi / 2, track=4)
            + ring_text('SOUTH AFRICA', 100, 100, 80, 14, '#e3c04b', math.pi / 2, flip=True, track=4)
            + '<circle cx="27" cy="100" r="3" fill="#e3c04b"/><circle cx="173" cy="100" r="3" fill="#e3c04b"/>'
            + scales(100, 60, .78, '#e3c04b', 4))


def document():
    return ('<path d="M42 12h82l38 38v138H42z" fill="url(#n)" stroke="url(#g)" stroke-width="6" stroke-linejoin="round"/>'
            '<path d="M124 12v38h38z" fill="url(#g)"/>' + text('B', 98, 116, 78, 'url(#g)', anchor='middle')
            + '<path d="M64 138h74M64 152h74M64 166h44" stroke="#c9a227" stroke-width="5" stroke-linecap="round"/>')


def balance_b():
    """Two Bs back to back on one post: a monogram that reads as a balance."""
    return ('<g fill="url(#g)"><path d="M108 22h30c25 0 40 12 40 33 0 15-8 26-21 31 18 4 29 17 29 36 0 25-18 40-47 40h-31z'
            'M124 37v42h13c16 0 25-7 25-22 0-14-9-20-25-20zM124 93v54h15c20 0 30-9 30-27 0-18-11-27-31-27z" fill-rule="evenodd"/>'
            '<path d="M92 22H62c-25 0-40 12-40 33 0 15 8 26 21 31-18 4-29 17-29 36 0 25 18 40 47 40h31z'
            'M76 37v42H63c-16 0-25-7-25-22 0-14 9-20 25-20zM76 93v54H61c-20 0-30-9-30-27 0-18 11-27 31-27z" fill-rule="evenodd"/>'
            '<path d="M60 174h80v9H60z"/></g>')


MARKS = [('1-pillars', pillars), ('2-shield', shield), ('3-monogram', tile),
         ('4-seal', seal), ('5-document', document), ('6-double-b', balance_b)]


def svg(w, h, body):
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w:.0f} {h:.0f}" role="img" '
            f'aria-label="BBCM Legal"><title>BBCM Legal</title>{DEFS}{body}</svg>\n')


OUT.mkdir(exist_ok=True)
for name, mark in MARKS:
    (OUT / f'{name}-symbol.svg').write_text(svg(200, 200, mark()))
    for tone, ink in (('light', NAVY), ('dark', '#ffffff')):
        sub = '#80600f' if tone == 'light' else '#e3c04b'
        w = width('BBCM', 104, 'b', 4)
        sub_track = (w - width('LEGAL', 42, 'b')) / 4
        body = (mark() + text('BBCM', 232, 118, 104, ink, track=4)
                + f'<path d="M232 136h{w:.0f}" stroke="{GOLD}" stroke-width="3"/>'
                + text('LEGAL', 232, 182, 42, sub, track=sub_track))
        (OUT / f'{name}-{tone}.svg').write_text(svg(232 + w + 12, 200, body))
print(len(list(OUT.glob('*.svg'))), 'files')


def animated():
    """Header logo with every part separate, so style.css can build it piece by piece."""
    cols = [f'<path class="col" style="--i:{i}" d="M{x} 78h24v7h-4v66h4v8h-24v-8h4v-66h-4z"/>' for i, x in enumerate((34, 70, 106, 142))]
    roof = '<path class="roof" d="M100 22 184 62v9H16v-9zM100 36 48 61h104z" fill-rule="evenodd"/>'
    base = '<path class="base" d="M22 164h156v9H22zM12 177h176v10H12z"/>'
    letters, x = [], 232
    for i, c in enumerate('BBCM'):
        letters.append(text(c, x, 118, 104, '#fff').replace('<path', f'<path class="ch" style="--i:{i}"'))
        x += width(c, 104) + 4
    w = width('BBCM', 104, 'b', 4)
    shape = roof + ''.join(cols) + base
    legal = text('LEGAL', 232, 182, 42, '#e3c04b', track=(w - width('LEGAL', 42, 'b')) / 4).replace('<path', '<path class="sub"')
    return (f'<svg class="mark" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {232 + w + 12:.0f} 200" aria-hidden="true">'
            f'{DEFS}<defs><linearGradient id="sh"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".5" stop-color="#fff" stop-opacity=".95"/>'
            f'<stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient><mask id="mk"><g fill="#fff">'
            f'{shape.replace("class=", "data-c=")}</g></mask></defs><g fill="url(#g)">{shape}</g>'
            f'<g mask="url(#mk)"><rect class="shine" x="-90" y="0" width="80" height="200" fill="url(#sh)"/></g>'
            f'{"".join(letters)}<path class="line" d="M232 136h{w:.0f}" stroke="{GOLD}" stroke-width="3"/>{legal}</svg>')


import re
for page in OUT.parent.glob('*.html'):
    html = page.read_text()
    page.write_text(re.sub(r'(<a class="logo"[^>]*>).*?(</a>)', lambda m: m[1] + animated() + m[2], html, count=1, flags=re.S))
