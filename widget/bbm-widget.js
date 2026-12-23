// BBM Legal widget for the Scriptable app on iPhone.
// It reads a short summary from the members' desk with this phone's own key. It cannot send or change anything.
// A tap on a part of it opens the panel below in Scriptable, at that part.
// The key is made on the desk under Settings, and kept in the phone's Keychain, never in this file.
const SITE = 'https://bbm.africa/'
const KEY = 'bbm-widget-key', LAST = 'bbm-widget-last'
const DEMO = typeof SAMPLE !== 'undefined' ? SAMPLE : null // made-up data, for testing only

const white = (a) => new Color('#ffffff', a)
const INK = new Color('#f6f8ff'), SOFT = new Color('#c9d3e8'), GOLD = new Color('#edd074'), RED = new Color('#ffb3a7'), GREEN = new Color('#a7e8c3')
const NAMES = { enquiries: 'Enquiries', bookings: 'Bookings', claims: 'Claims', whatsapp: 'WhatsApp', website: 'Website' }
const ICONS = { enquiries: 'envelope.fill', bookings: 'calendar', claims: 'doc.text.fill', whatsapp: 'message.fill', website: 'globe' }

async function read() {
  if (DEMO) return DEMO
  const out = { data: null, site: 'offline', note: '' }
  const home = new Request(SITE)
  home.method = 'HEAD'; home.timeoutInterval = 8
  const ask = new Request(`${SITE}desk/api.php?do=widget`)
  ask.headers = { 'X-BBM-Phone': Keychain.get(KEY) }; ask.timeoutInterval = 12
  const [, text] = await Promise.all([home.load().then(() => { out.site = home.response.statusCode === 200 ? 'up' : 'down' }).catch(() => {}), ask.loadString().catch(() => '')])
  if (out.site === 'offline') { // is it the site, or this phone's own connection?
    const other = new Request('https://captive.apple.com/hotspot-detect.html'); other.timeoutInterval = 5
    await other.load().then(() => { out.site = 'down' }).catch(() => {})
  }
  const code = text ? ask.response.statusCode : 0
  if (code === 401) { // cancelled on the desk: forget what was shown
    if (Keychain.contains(LAST)) Keychain.remove(LAST)
    out.note = 'Not connected. Open Scriptable to add a new key.'
    return out
  }
  try { if (code !== 200) throw 0; out.data = JSON.parse(text); Keychain.set(LAST, text) } catch {
    if (Keychain.contains(LAST)) out.data = JSON.parse(Keychain.get(LAST))
    out.note = out.data ? `Last seen ${when(out.data.at)}` : 'No answer from bbm.africa'
  }
  return out
}

// ---- Words ----
const MONTHS = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ')
const saNow = () => new Date(Date.now() + 72e5).toISOString().slice(0, 16).replace('T', ' ') // South African time, wherever the phone is
function when(at) {
  const days = Math.round((Date.parse(at.slice(0, 10)) - Date.parse(saNow().slice(0, 10))) / 864e5)
  return days === 0 ? at.slice(11) : days === 1 ? `Tomorrow ${at.slice(11)}` : `${+at.slice(8, 10)} ${MONTHS[at.slice(5, 7) - 1]}${days > 0 ? ` ${at.slice(11)}` : ''}`
}
const total = (d) => d.unread.enquiries + d.unread.bookings + d.unread.claims + d.whatsapp

// A tap runs this script in the app and says which list to open. On the small widget the whole of it is one button.
function panelAt(list) {
  const u = URLScheme.forRunningScript()
  return `${u}${u.includes('?') ? '&' : '?'}list=${list}`
}

// ---- Glass ----
function line(to, text, size, color, bold) {
  const t = to.addText(String(text))
  t.font = bold ? Font.semiboldSystemFont(size) : Font.systemFont(size)
  t.textColor = color; t.lineLimit = 1; t.minimumScaleFactor = 0.8
  return t
}
function icon(to, name, size, color) {
  const i = to.addImage(SFSymbol.named(name).image)
  i.imageSize = new Size(size, size); i.tintColor = color
}
function pane(to, pad, tint) {
  const s = to.addStack(), g = new LinearGradient()
  g.colors = tint ? [new Color('#ff6b57', 0.5), new Color('#c22f20', 0.34)] : [white(0.26), white(0.07), white(0.13)]
  g.locations = tint ? [0, 1] : [0, 0.55, 1]
  g.startPoint = new Point(0, 0); g.endPoint = new Point(1, 1)
  s.backgroundGradient = g
  s.cornerRadius = 14; s.borderWidth = 1; s.borderColor = white(0.3)
  s.setPadding(...pad)
  s.centerAlignContent()
  return s
}
function top(to, r, size) {
  const h = to.addStack(); h.centerAlignContent()
  icon(h, 'building.columns.fill', size, GOLD)
  h.addSpacer(6); line(h, 'BBM Legal', size, GOLD, true); h.addSpacer()
  const [name, words, color] = STATE[r.site]
  icon(h, name, size - 1, color); h.addSpacer(4); line(h, words, size - 2, color, true)
}
function row(to, i) {
  const r = to.addStack(); r.centerAlignContent(); r.url = panelAt(i.flag === 'urgent' ? 'urgent' : i.from === 'website' ? 'whatsapp' : i.from)
  const color = i.flag ? RED : i.new ? GOLD : SOFT
  icon(r, i.flag ? 'exclamationmark.triangle.fill' : ICONS[i.from], 13, color)
  r.addSpacer(8)
  const t = r.addStack(); t.layoutVertically()
  line(t, i.name || 'No name', 13, INK, i.new)
  line(t, `${i.flag === 'urgent' ? 'Urgent: ' : i.flag === 'suspect' ? 'Suspicious: ' : ''}${i.about || NAMES[i.from]}`, 11, i.flag ? RED : SOFT)
  r.addSpacer()
  const c = r.addStack(); c.size = new Size(40, 0); c.addSpacer(); line(c, when(i.at), 11, SOFT) // its own width, so a long subject cannot squeeze it
}
function tile(to, d, k) {
  const n = k === 'whatsapp' ? d.whatsapp : d.unread[k], p = pane(to, [8, 10, 8, 10])
  p.layoutVertically(); p.url = panelAt(k)
  const h = p.addStack(); h.centerAlignContent(); icon(h, ICONS[k], 11, n ? GOLD : SOFT); h.addSpacer()
  p.addSpacer(2); line(p, n, 22, INK, true); line(p, NAMES[k], 10, SOFT)
}
function urgent(to, d) {
  const p = pane(to, [6, 10, 6, 10], true)
  icon(p, 'exclamationmark.triangle.fill', 12, white(1)); p.addSpacer(6)
  line(p, `${d.urgent} urgent`, 12, white(1), true); p.addSpacer()
}

const STATE = { up: ['checkmark.circle.fill', 'Site up', GREEN], down: ['exclamationmark.triangle.fill', 'Site down', RED], offline: ['wifi.slash', 'No signal', SOFT] }

// ---- Sizes ----
function small(w, r, d) {
  icon(w, 'building.columns.fill', 14, r.site === 'down' ? RED : GOLD)
  w.addSpacer()
  line(w, total(d), 44, INK, true)
  line(w, 'new messages', 13, SOFT)
  w.addSpacer()
  if (d.urgent) urgent(w, d)
  else line(w, r.site === 'down' ? 'Site down' : r.note || (d.next ? `Next ${when(d.next.at)}` : `${d.follow} follow-ups due`), 12, r.site === 'down' ? RED : GOLD, true)
}
function medium(w, r, d) {
  top(w, r, 13); w.addSpacer(8)
  const b = w.addStack()
  const p = pane(b, [8, 12, 8, 12]); p.layoutVertically(); p.url = panelAt(d.urgent ? 'urgent' : 'all'); p.size = new Size(118, 0)
  line(p, total(d), 32, INK, true); line(p, 'new', 11, SOFT); p.addSpacer(4)
  line(p, d.urgent ? `${d.urgent} urgent` : `${d.follow} follow-ups`, 11, d.urgent ? RED : GOLD, true)
  line(p, r.note || (d.next ? `Next ${when(d.next.at)}` : 'None booked'), 10, SOFT)
  b.addSpacer(12)
  const l = b.addStack(); l.layoutVertically()
  if (!d.items.length) line(l, 'All answered', 13, SOFT)
  d.items.slice(0, 3).forEach((i, n) => { if (n) l.addSpacer(6); row(l, i) })
}
function large(w, r, d) {
  top(w, r, 15); w.addSpacer(10)
  const t = w.addStack()
  ;['enquiries', 'bookings', 'claims', 'whatsapp'].forEach((k, n) => { if (n) t.addSpacer(7); tile(t, d, k) })
  w.addSpacer(8)
  const p = pane(w, [8, 12, 8, 12])
  icon(p, 'clock.fill', 14, GOLD); p.addSpacer(8)
  const x = p.addStack(); x.layoutVertically()
  line(x, d.next ? `${when(d.next.at)}, ${d.next.name}` : 'No consultation booked', 13, INK, true)
  line(x, `${d.follow} follow-up${d.follow === 1 ? '' : 's'} due today`, 11, SOFT)
  p.addSpacer()
  if (d.urgent) line(p, `${d.urgent} urgent`, 13, RED, true)
  w.addSpacer(10)
  if (!d.items.length) line(w, 'All answered', 14, SOFT)
  d.items.slice(0, 4).forEach((i, n) => { if (n) w.addSpacer(7); row(w, i) })
  w.addSpacer()
  if (r.note) line(w, r.note, 10, SOFT)
}
function lock(w, r, d) { // Lock Screen: numbers only, because a locked phone can be read by anyone
  if (config.widgetFamily === 'accessoryCircular') { w.addAccessoryWidgetBackground = true; const t = line(w, total(d), 22, white(1), true); t.centerAlignText(); return }
  line(w, `BBM Legal: ${total(d)} new`, 14, white(1), true)
  line(w, d.urgent ? `${d.urgent} urgent` : `${d.follow} follow-ups due`, 13, white(1))
  line(w, r.site === 'down' ? 'Site down' : d.next ? `Next ${when(d.next.at)}` : 'None booked', 13, white(1))
}

async function background() {
  const fm = FileManager.local(), path = fm.joinPath(fm.cacheDirectory(), 'bbm-glass.jpg')
  try {
    if (!fm.fileExists(path)) fm.writeImage(path, await new Request(`${SITE}widget/glass.jpg`).loadImage())
    return fm.readImage(path)
  } catch { return null }
}
async function build(family) {
  const w = new ListWidget(), r = await read()
  w.url = panelAt(r.data && r.data.urgent ? 'urgent' : 'all')
  w.refreshAfterDate = new Date(Date.now() + 9e5) // iOS decides the exact moment
  if (family.startsWith('accessory')) { if (r.data) lock(w, r, r.data); else line(w, 'BBM Legal: no data', 13, white(1)); return w }
  const g = new LinearGradient()
  g.colors = [new Color('#1c2c52'), new Color('#0b1326'), new Color('#33290f')]; g.locations = [0, 0.6, 1]
  g.startPoint = new Point(0, 0); g.endPoint = new Point(1, 1)
  w.backgroundGradient = g
  const picture = await background()
  if (picture) w.backgroundImage = picture
  w.setPadding(14, 14, 14, 14)
  if (!r.data) { icon(w, 'building.columns.fill', 18, GOLD); w.addSpacer(8); const t = line(w, r.note, 13, INK, true); t.lineLimit = 4 }
  else (family === 'small' ? small : family === 'medium' ? medium : large)(w, r, r.data)
  return w
}

// ---- In the app: add the key once ----
async function key() {
  const a = new Alert()
  a.title = 'Connect this phone'; a.message = 'On the desk, open Settings, then Phone widget, and make a key. Paste it here.'
  a.addSecureTextField('Key'); a.addAction('Connect'); a.addCancelAction('Cancel')
  if (await a.presentAlert() !== 0) return false
  Keychain.set(KEY, a.textFieldValue(0).trim())
  if ((await read()).note.startsWith('Not connected')) { Keychain.remove(KEY); const b = new Alert(); b.title = 'That key did not work'; b.message = 'Make a new key on the desk and try again.'; b.addAction('OK'); await b.presentAlert(); return false }
  return true
}

// ---- The panel: filters, a list that opens, and refresh ----
// Names and subjects come from strangers, so the page only ever writes them as text, never as code.
const safe = (x) => JSON.stringify(x).replace(/</g, '\\u003c')
const PANEL = (first) => `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<style>
*{box-sizing:border-box;margin:0;-webkit-tap-highlight-color:transparent}
body{min-height:100vh;padding:26px 16px 50px;background:#0b1326 linear-gradient(150deg,#1c2c52,#0b1326 55%,#33290f) fixed;color:#f6f8ff;font:17px/1.35 -apple-system,system-ui,sans-serif;overflow-x:hidden}
body:before{content:"";position:fixed;z-index:-1;left:-40%;top:-20%;width:120vw;height:120vw;border-radius:50%;background:radial-gradient(closest-side,#d9b64a4d,#d9b64a00);animation:drift 14s ease-in-out infinite alternate}
@keyframes drift{to{transform:translate(50vw,70vw) scale(1.3)}}
.glass{background:linear-gradient(140deg,#ffffff3d,#ffffff12 55%,#ffffff21);box-shadow:inset 0 0 0 1px #ffffff42,inset 0 1px 0 #ffffff70,0 12px 30px #0005;-webkit-backdrop-filter:blur(20px) saturate(170%);backdrop-filter:blur(20px) saturate(170%)}
header{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:16px}
h1{font:500 27px/1.1 Georgia,serif;color:#edd074}
#site{font-size:14px;color:#c9d3e8;margin-top:3px}
a,button{color:inherit;font:inherit;text-decoration:none;border:0}
#refresh{flex:none;padding:11px 18px;border-radius:99px;font-weight:600}
#refresh.busy{opacity:.5;pointer-events:none}
#next{border-radius:22px;padding:15px 18px;margin-bottom:14px}
#next b{display:block}#next span,li small{color:#c9d3e8;font-size:14px}
nav{display:flex;gap:8px;overflow-x:auto;margin:0 -16px 14px;padding:2px 16px;scrollbar-width:none}
nav::-webkit-scrollbar{display:none}
nav button{flex:none;min-height:44px;padding:0 16px;border-radius:99px;font-weight:600;transition:transform .2s}
nav button:active,li button:active,#refresh:active{transform:scale(.96)}
nav button[aria-pressed=true]{background:#edd074;color:#14203a;box-shadow:none}
ul{list-style:none;padding:0;display:grid;gap:10px}
li{border-radius:20px;overflow:hidden;animation:in .5s cubic-bezier(.16,1,.3,1) both;animation-delay:calc(var(--i)*45ms)}
@keyframes in{from{opacity:0;transform:translateY(24px) scale(.97)}}
li button{display:block;width:100%;padding:14px 18px;background:none;text-align:left}
li .top{display:flex;justify-content:space-between;gap:12px}
li .top span:first-child{overflow-wrap:anywhere}
li.new .top span:first-child{font-weight:650}
li .top small{flex:none}
li p{color:#c9d3e8;font-size:15px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
li.flag p{color:#ffb3a7}
li.open p{white-space:normal}
li .more{display:none;padding:0 18px 16px}
li.open .more{display:block}
.go{display:inline-block;margin-top:10px;padding:11px 18px;border-radius:99px;background:#edd074;color:#14203a;font-weight:600}
#none,#note{color:#c9d3e8;padding:10px 4px}
@media (prefers-reduced-motion:reduce){*{animation:none!important;transition:none!important}}
</style>
<header><div><h1>BBM Legal</h1><p id="site"></p></div><a id="refresh" class="glass" href="${SITE}panel-refresh">Refresh</a></header>
<div id="next" class="glass"><b></b><span></span></div>
<nav></nav><ul></ul><p id="none"></p><p id="note"></p>
<script>
const SITE=${safe(SITE)},NAMES=${safe(NAMES)};let r,list=${safe(first)};
const $=(q)=>document.querySelector(q),el=(t,c,x)=>{const e=document.createElement(t);if(c)e.className=c;if(x!=null)e.textContent=x;return e};
const inList=(i,k)=>k==='all'||(k==='urgent'?i.flag==='urgent':k==='whatsapp'?i.from==='whatsapp'||i.from==='website':i.from===k);
function draw(){
 const d=r.data;$('#refresh').classList.remove('busy');
 $('#site').textContent=r.site==='up'?'Website is up':r.site==='down'?'Website is down':'No signal';
 $('#note').textContent=r.note;$('ul').replaceChildren();$('nav').replaceChildren();$('#none').textContent='';$('#next').hidden=!d;
 if(!d)return;
 $('#next b').textContent=d.next?d.next.when+', '+d.next.name:'No consultation booked';
 $('#next span').textContent=(d.next&&d.next.how?d.next.how+'. ':'')+d.follow+' follow-up'+(d.follow===1?'':'s')+' due today';
 const n={all:d.unread.enquiries+d.unread.bookings+d.unread.claims+d.whatsapp,urgent:d.urgent,enquiries:d.unread.enquiries,bookings:d.unread.bookings,claims:d.unread.claims,whatsapp:d.whatsapp};
 for(const k in n){const b=el('button','glass',(k==='all'?'All':k==='urgent'?'Urgent':NAMES[k])+' '+n[k]);b.setAttribute('aria-pressed',k===list);b.onclick=()=>{list=k;draw()};$('nav').append(b)}
 const chosen=$('nav [aria-pressed=true]');if(chosen)chosen.scrollIntoView({inline:'center',block:'nearest'});
 const items=d.items.filter(i=>inList(i,list));if(!items.length)$('#none').textContent='Nothing here';
 items.forEach((i,at)=>{
  const li=el('li','glass'+(i.new?' new':'')+(i.flag?' flag':'')),b=el('button'),top=el('span','top'),more=el('div','more');
  li.style.setProperty('--i',Math.min(at,10));
  top.append(el('span','',i.name||'No name'),el('small','',i.when));
  b.append(top,el('p','',(i.flag==='urgent'?'Urgent: ':i.flag==='suspect'?'Suspicious: ':'')+(i.about||NAMES[i.from])));
  b.setAttribute('aria-expanded','false');b.onclick=()=>b.setAttribute('aria-expanded',li.classList.toggle('open'));
  const go=el('a','go','Open on the desk');go.href=SITE+'desk/#'+(i.from==='whatsapp'||i.from==='website'?'whatsapp':'email');
  more.append(el('small','',NAMES[i.from]+(!i.new?', already opened':i.from==='whatsapp'||i.from==='website'?', waiting for a reply':', not opened yet')+(i.flag==='suspect'?'. The sender could not be confirmed. Do not open links in it.':'')),el('br'),go);
  li.append(b,more);$('ul').append(li)});
}
$('#refresh').onclick=()=>$('#refresh').classList.add('busy');
function show(x){r=x;draw()}
</script></html>`

const forPanel = (r) => !r.data ? r : { ...r, data: { ...r.data, next: r.data.next && { ...r.data.next, when: when(r.data.next.at) }, items: r.data.items.map((i) => ({ ...i, when: when(i.at) })) } }
async function panel(r, list) {
  const v = new WebView()
  await v.loadHTML(PANEL(list))
  const show = (x) => v.evaluateJavaScript(`show(${safe(forPanel(x))});0`)
  v.shouldAllowRequest = (q) => { // the page itself goes nowhere: refresh stays here, the desk opens in Safari
    if (q.url === `${SITE}panel-refresh`) { read().then(show); return false }
    if (q.url.startsWith(`${SITE}desk/`)) { Safari.open(q.url); return false }
    return q.url.startsWith('about:')
  }
  await show(r)
  await v.present(true)
}

async function main() {
  if (config.runsInWidget || config.runsInAccessoryWidget) {
    if (!DEMO && !Keychain.contains(KEY)) { const w = new ListWidget(); line(w, 'Open Scriptable to connect', 12, INK, true).lineLimit = 3; w.setPadding(14, 14, 14, 14); w.backgroundColor = new Color('#0b1326'); Script.setWidget(w) }
    else Script.setWidget(await build(config.widgetFamily))
    return
  }
  if (!Keychain.contains(KEY) && !(await key())) return
  let r = await read()
  if (r.note.startsWith('Not connected')) { Keychain.remove(KEY); if (!(await key())) return; r = await read() }
  const list = args.queryParameters.list
  await panel(r, ['urgent', 'enquiries', 'bookings', 'claims', 'whatsapp'].includes(list) ? list : 'all')
}
await main()
Script.complete()
