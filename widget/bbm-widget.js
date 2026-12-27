// BBM Legal for iPhone: the WhatsApp CRM and the Email CRM as widgets and a small app, for the Scriptable app.
// It reads a short summary from the members' desk with this phone's own key. It cannot send or change anything there.
// Widget "Parameter": whatsapp, email, or empty for both. A tap opens the app below at that part.
// The key is made on the desk under Settings, and kept in the phone's Keychain, never in this file.
const SITE = 'https://bbm.africa/', ART = 'https://chedevs1111.github.io/bbcm-website/widget/'
const KEY = 'bbm-widget-key', LAST = 'bbm-widget-last', ALERTS = 'bbm-widget-alerts', SEEN = 'bbm-widget-seen', BOOKED = 'bbm-widget-booked'
const DEMO = typeof SAMPLE !== 'undefined' ? SAMPLE : null // made-up data, for testing only
// The standard wording from QUICK and FOLLOW in desk/whatsapp.mjs. Change them together.
const REPLIES = [
  ["Fees", "Clients usually pay once the matter is finalised, often after a pension fund has paid out. The amount depends on the matter. Please tell us what the matter is about and whether anything is in dispute, and we will send you the amount and the terms in writing before you decide."],
  ["Request an attorney", "We can look for an attorney. Please send us the type of matter, the court or area, the language, and the names of both sides so that we can check for conflicts."],
  ["What to send", "Please send us the names of both sides, who represents each of them, the court and case number if there is one, and a short list of what is in dispute."],
  ["Refer a matter", "Thank you. To set up a mediation, please send us the names of both sides, who represents each of them, the court and case number if there is one, and what is in dispute. We check for conflicts first and then reply about the next step."],
  ["Follow-up 1", "Good day, this is BBM Legal. We are following up on your message. Would you still like us to help with this matter?"],
  ["Follow-up 2", "Good day, this is BBM Legal. We have not heard from you yet. If it helps, we can call you or meet by video."],
  ["Follow-up 3", "Good day, this is BBM Legal. This is our last message about your enquiry. We will close it for now. You are welcome to contact us again at any time."],
]

const white = (a) => new Color('#ffffff', a)
const INK = new Color('#f8faff'), SOFT = new Color('#d5deef'), GOLD = new Color('#f3d987'), RED = new Color('#ffb9ae'), GREEN = new Color('#9df0c0'), BLUE = new Color('#b4d2ff')
const NAMES = { enquiries: 'Enquiries', bookings: 'Bookings', claims: 'Claims', whatsapp: 'WhatsApp', website: 'Website' }
const ICONS = { enquiries: 'envelope.fill', bookings: 'calendar', claims: 'doc.text.fill', whatsapp: 'message.fill', website: 'globe' }
const stored = (k) => Keychain.contains(k) ? Keychain.get(k) : ''
const forget = (...keys) => keys.forEach((k) => { if (Keychain.contains(k)) Keychain.remove(k) })

async function read() {
  if (DEMO) return DEMO
  const out = { data: null, site: 'offline', note: '', fresh: false }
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
    forget(LAST, SEEN); await Notification.removePending(['bbm-next'])
    out.note = 'Not connected. Open Scriptable to add a new key.'
    return out
  }
  try { if (code !== 200) throw 0; out.data = JSON.parse(text); out.fresh = true; Keychain.set(LAST, text) } catch {
    if (Keychain.contains(LAST)) out.data = JSON.parse(Keychain.get(LAST))
    out.note = out.data ? `Last seen ${when(out.data.at)}` : 'No answer from bbm.africa'
  }
  return out
}

// ---- Words ----
const MONTHS = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ')
const saNow = () => new Date(Date.now() + 72e5).toISOString().slice(0, 16).replace('T', ' ') // South African time, wherever the phone is
const dateOf = (at) => new Date(`${at.replace(' ', 'T')}:00+02:00`)
function when(at) {
  const days = Math.round((Date.parse(at.slice(0, 10)) - Date.parse(saNow().slice(0, 10))) / 864e5)
  return days === 0 ? at.slice(11) : days === 1 ? `Tomorrow ${at.slice(11)}` : `${+at.slice(8, 10)} ${MONTHS[at.slice(5, 7) - 1]}${days > 0 ? ` ${at.slice(11)}` : ''}`
}
function waited(at) {
  const m = Math.max(0, Math.round((Date.now() - dateOf(at)) / 6e4))
  return m < 60 ? `${m} min` : m < 1440 ? `${Math.floor(m / 60)} h` : `${Math.floor(m / 1440)} d`
}
const some = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`
const chat = (i) => i.from === 'whatsapp' || i.from === 'website'
const mails = (d) => d.unread.enquiries + d.unread.bookings + d.unread.claims
const total = (d) => mails(d) + d.whatsapp
const of = (d, kind) => kind === 'whatsapp' ? d.items.filter(chat) : kind === 'email' ? d.items.filter((i) => !chat(i)) : d.items
const urgentIn = (d, kind) => of(d, kind).filter((i) => i.flag === 'urgent').length
const longest = (list) => list.filter((i) => i.new).map((i) => i.at).sort()[0]

// ---- Alerts: only counts, never a name, because a locked phone can be read by anyone ----
const idOf = (i) => [i.from, i.at, i.name].join('|')
async function alerts(r, looking) {
  if (!r.fresh) return
  const fresh = r.data.items.filter((i) => i.new), ids = fresh.map(idOf), on = stored(ALERTS) === 'on'
  const known = Keychain.contains(SEEN) ? JSON.parse(Keychain.get(SEEN)) : ids // the first time, nothing counts as new
  const news = fresh.filter((i) => !known.includes(idOf(i))), now = new Date(Date.now() + 72e5)
  const working = now.getUTCDay() % 6 !== 0 && now.getUTCHours() >= 7 && now.getUTCHours() < 18
  const tell = looking || !on || working ? news : news.filter((i) => i.flag === 'urgent') // the rest waits for the next working morning
  Keychain.set(SEEN, JSON.stringify(ids.filter((id) => known.includes(id) || tell.some((i) => idOf(i) === id))))
  await Notification.removePending(['bbm-next'])
  if (!on) return
  if (tell.length && !looking) {
    const u = tell.filter((i) => i.flag === 'urgent').length, n = new Notification()
    n.identifier = 'bbm-new'; n.title = 'BBM Legal'; n.sound = 'default'
    n.body = u ? `${some(u, 'urgent message')}${tell.length > u ? ` and ${tell.length - u} more` : ''}` : some(tell.length, 'new message')
    n.openURL = panelAt(u ? 'today' : tell.every(chat) ? 'whatsapp' : tell.some(chat) ? 'today' : 'email')
    await n.schedule()
  }
  const at = r.data.next && new Date(dateOf(r.data.next.at) - 18e5)
  if (at && at > new Date()) {
    const n = new Notification()
    n.identifier = 'bbm-next'; n.title = 'BBM Legal'; n.sound = 'default'; n.body = 'Consultation in 30 minutes'; n.openURL = panelAt('today')
    n.setTriggerDate(at); await n.schedule()
  }
}

// A tap runs this script in the app and says which part to open. On the small widget the whole of it is one button.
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
function big(to, n, size) { const t = line(to, n, size, INK); t.font = Font.boldRoundedSystemFont(size); return t }
function icon(to, name, size, color) {
  const i = to.addImage(SFSymbol.named(name).image)
  i.imageSize = new Size(size, size); i.tintColor = color
}
const TINTS = { clear: ['#ffffff', '#ffffff'], whatsapp: ['#7dffb8', '#1fae66'], email: ['#a9cbff', '#3f78e0'], urgent: ['#ff8d7c', '#d23322'] }
function pane(to, pad, tint = 'clear', round = 18) {
  const s = to.addStack(), g = new LinearGradient(), [a, b] = TINTS[tint], k = tint === 'urgent' ? 3.2 : 1
  g.colors = [new Color('#ffffff', 0.42), new Color(a, 0.2 * k), new Color(b, 0.12 * k), new Color('#ffffff', 0.24)]
  g.locations = [0, 0.22, 0.78, 1]
  g.startPoint = new Point(0, 0); g.endPoint = new Point(0.75, 1)
  s.backgroundGradient = g
  s.cornerRadius = round; s.borderWidth = 1; s.borderColor = white(0.42)
  s.setPadding(...pad)
  s.centerAlignContent()
  return s
}
const STATE = { up: ['checkmark.circle.fill', 'Site up', GREEN], down: ['exclamationmark.triangle.fill', 'Site down', RED], offline: ['wifi.slash', 'No signal', SOFT] }
const KINDS = { whatsapp: ['message.fill', 'WhatsApp', GREEN], email: ['envelope.fill', 'Email', BLUE], both: ['building.columns.fill', 'BBM Legal', GOLD] }
function top(to, r, kind, size) {
  const h = to.addStack(); h.centerAlignContent()
  const [name, words, color] = KINDS[kind], [n2, w2, c2] = STATE[r.site]
  icon(h, name, size, color); h.addSpacer(6); line(h, kind === 'both' ? words : `BBM ${words}`, size, color, true); h.addSpacer()
  if (r.note) line(h, r.note, size - 3, SOFT)
  else { icon(h, n2, size - 2, c2); h.addSpacer(4); line(h, w2, size - 3, c2, true) }
}
function row(to, i) {
  const r = to.addStack(); r.centerAlignContent(); r.url = panelAt(chat(i) ? 'whatsapp' : i.from)
  icon(r, i.flag ? 'exclamationmark.triangle.fill' : ICONS[i.from], 14, i.flag ? RED : i.new ? (chat(i) ? GREEN : BLUE) : SOFT)
  r.addSpacer(9)
  const t = r.addStack(); t.layoutVertically()
  line(t, i.name || 'No name', 13, INK, i.new)
  line(t, `${i.flag === 'urgent' ? 'Urgent: ' : i.flag === 'suspect' ? 'Suspicious: ' : ''}${i.about || NAMES[i.from]}`, 11, i.flag ? RED : SOFT)
  r.addSpacer()
  const c = r.addStack(); c.size = new Size(42, 0); c.addSpacer(); line(c, i.new ? waited(i.at) : 'Read', 11, i.new && Date.now() - dateOf(i.at) > 864e5 ? GOLD : SOFT) // its own width, so a long subject cannot squeeze it
}
/** The next consultation. Inside a day it counts down by itself, with no refresh. */
function next(to, d, size) {
  if (!d.next) return line(to, 'No consultation booked', size, INK, true)
  const at = dateOf(d.next.at), soon = at - Date.now()
  if (soon <= 0 || soon > 864e5) return line(to, `${when(d.next.at)}, ${d.next.name}`, size, INK, true)
  const s = to.addStack(); s.centerAlignContent()
  line(s, `${d.next.at.slice(11)}, ${d.next.name}`, size, INK, true); s.addSpacer(8)
  const t = s.addDate(at); t.applyRelativeStyle(); t.font = Font.systemFont(size - 1); t.textColor = GOLD; t.lineLimit = 1; t.minimumScaleFactor = 0.7
}
function crm(to, d, kind, size) {
  const n = kind === 'whatsapp' ? d.whatsapp : mails(d), u = urgentIn(d, kind), p = pane(to, [10, 12, 10, 12], u ? 'urgent' : kind), old = longest(of(d, kind))
  p.layoutVertically(); p.url = panelAt(kind)
  const h = p.addStack(); h.centerAlignContent(); icon(h, KINDS[kind][0], 12, KINDS[kind][2]); h.addSpacer(6); line(h, KINDS[kind][1], 12, INK, true); h.addSpacer()
  const m = p.addStack(); m.bottomAlignContent(); big(m, n, size); m.addSpacer(6); line(m, kind === 'whatsapp' ? 'waiting' : 'unread', 11, SOFT)
  line(p, u ? `${u} urgent` : old ? `Longest ${waited(old)}` : 'All answered', 11, u ? white(1) : old ? GOLD : GREEN, true)
}
function stat(to, name, n, words, tint, list, color) {
  const p = pane(to, [8, 10, 8, 10], tint, 16); p.layoutVertically(); p.url = panelAt(list)
  const h = p.addStack(); icon(h, name, 12, n ? color : SOFT); h.addSpacer()
  p.addSpacer(2); big(p, n, 24); line(p, words, 10, SOFT)
}
const stats = (to, d, kind) => {
  const s = to.addStack(), u = urgentIn(d, 'whatsapp')
  const all = kind === 'email' ? ['enquiries', 'bookings', 'claims'].map((k) => [ICONS[k], d.unread[k], NAMES[k], 'email', k, BLUE])
    : [['message.fill', d.whatsapp, 'Waiting', 'whatsapp', 'whatsapp', GREEN], ['exclamationmark.triangle.fill', u, 'Urgent', u ? 'urgent' : 'clear', 'whatsapp', RED], ['arrow.uturn.forward', d.follow, 'Follow-ups', 'clear', 'whatsapp', GOLD]]
  all.forEach((x, n) => { if (n) s.addSpacer(8); stat(s, ...x) })
}

// ---- Sizes ----
function small(w, r, d, kind) {
  const [name, words, color] = KINDS[kind]
  const h = w.addStack(); h.centerAlignContent(); icon(h, name, 14, r.site === 'down' ? RED : color); h.addSpacer(6); line(h, words, 13, color, true); h.addSpacer()
  w.addSpacer()
  if (kind === 'both') ['whatsapp', 'email'].forEach((k, n) => {
    if (n) w.addSpacer(6)
    const u = urgentIn(d, k), p = pane(w, [4, 10, 4, 12], u ? 'urgent' : k, 14)
    icon(p, KINDS[k][0], 14, KINDS[k][2]); p.addSpacer(); if (u) { icon(p, 'exclamationmark.triangle.fill', 12, white(1)); p.addSpacer(6) } big(p, k === 'whatsapp' ? d.whatsapp : mails(d), 24)
  })
  else { big(w, kind === 'whatsapp' ? d.whatsapp : mails(d), 46); line(w, kind === 'whatsapp' ? 'waiting for a reply' : 'unread emails', 12, SOFT) }
  w.addSpacer()
  const u = kind === 'both' ? 0 : urgentIn(d, kind), old = longest(of(d, kind))
  if (u) { const p = pane(w, [5, 10, 5, 10], 'urgent', 12); icon(p, 'exclamationmark.triangle.fill', 12, white(1)); p.addSpacer(6); line(p, `${u} urgent`, 12, white(1), true); p.addSpacer() }
  else line(w, r.site === 'down' ? 'Site down' : r.note || (kind === 'both' ? (d.next ? `Next ${when(d.next.at)}` : 'None booked') : old ? `Longest ${waited(old)}` : 'All answered'), 11, r.site === 'down' ? RED : GOLD, true)
}
function medium(w, r, d, kind) {
  top(w, r, kind, 13); w.addSpacer()
  const b = w.addStack()
  if (kind === 'both') {
    crm(b, d, 'whatsapp', 28); b.addSpacer(10); crm(b, d, 'email', 28); w.addSpacer(8)
    const s = w.addStack(); s.centerAlignContent(); s.url = panelAt('today'); icon(s, 'clock.fill', 12, GOLD); s.addSpacer(7); next(s, d, 12); s.addSpacer(); w.addSpacer()
    return
  }
  const p = pane(b, [8, 12, 8, 12], urgentIn(d, kind) ? 'urgent' : kind); p.layoutVertically(); p.url = panelAt(kind); p.size = new Size(104, 0)
  big(p, kind === 'whatsapp' ? d.whatsapp : mails(d), 32); line(p, kind === 'whatsapp' ? 'waiting' : 'unread', 11, SOFT); p.addSpacer(4)
  const u = urgentIn(d, kind)
  line(p, u ? `${u} urgent` : kind === 'whatsapp' ? some(d.follow, 'follow-up') : some(d.unread.bookings, 'booking'), 11, u ? white(1) : GOLD, true)
  b.addSpacer(12)
  const l = b.addStack(), items = of(d, kind); l.layoutVertically()
  if (!items.length) line(l, 'All answered', 13, SOFT)
  items.slice(0, 3).forEach((i, n) => { if (n) l.addSpacer(6); row(l, i) })
  w.addSpacer()
}
function large(w, r, d, kind) {
  const items = of(d, kind)
  top(w, r, kind, 15); w.addSpacer(10)
  if (kind === 'both') { const b = w.addStack(); crm(b, d, 'whatsapp', 32); b.addSpacer(10); crm(b, d, 'email', 32) }
  else stats(w, d, kind)
  if (kind === 'both' || items.length < 4) {
    w.addSpacer(8)
    const p = pane(w, [8, 12, 8, 12]); p.url = panelAt('today'); icon(p, 'clock.fill', 14, GOLD); p.addSpacer(9)
    const x = p.addStack(); x.layoutVertically(); next(x, d, 13)
    line(x, `${some(d.follow, 'follow-up')} due today`, 11, SOFT); p.addSpacer()
  }
  w.addSpacer(10)
  if (!items.length) line(w, 'All answered', 14, SOFT)
  items.slice(0, kind === 'both' ? 3 : 4).forEach((i, n) => { if (n) w.addSpacer(8); row(w, i) })
  w.addSpacer()
  const b = w.addStack()
  ;[['arrowshape.turn.up.left.fill', 'Replies', 'replies'], kind === 'email' ? ['message.fill', 'WhatsApp', 'whatsapp'] : ['envelope.fill', 'Email', 'email'], ['sun.max.fill', 'Today', 'today']].forEach(([name, words, list], n) => {
    if (n) b.addSpacer(8)
    const p = pane(b, [7, 6, 7, 6], 'clear', 15); p.url = panelAt(list); p.addSpacer(); icon(p, name, 12, GOLD); p.addSpacer(6); line(p, words, 12, INK, true); p.addSpacer()
  })
}
function lock(w, r, d, kind) { // Lock Screen: numbers only, because a locked phone can be read by anyone
  const n = kind === 'whatsapp' ? d.whatsapp : kind === 'email' ? mails(d) : total(d), u = urgentIn(d, kind)
  if (config.widgetFamily === 'accessoryCircular') { w.addAccessoryWidgetBackground = true; const s = w.addStack(); s.addSpacer(); icon(s, KINDS[kind][0], 14, white(1)); s.addSpacer(); line(w, n, 20, white(1), true).centerAlignText(); return }
  if (config.widgetFamily === 'accessoryInline') { line(w, `${kind === 'both' ? 'BBM' : KINDS[kind][1]}: ${n} new${u ? `, ${u} urgent` : ''}`, 13, white(1)); return }
  line(w, kind === 'both' ? `${d.whatsapp} WhatsApp, ${mails(d)} email` : `${KINDS[kind][1]}: ${n} new`, 14, white(1), true)
  line(w, u ? `${u} urgent` : `${some(d.follow, 'follow-up')} due`, 13, white(1))
  line(w, r.site === 'down' ? 'Site down' : d.next ? `Next ${when(d.next.at)}` : 'None booked', 13, white(1))
}

async function background(kind) {
  const fm = FileManager.local(), path = fm.joinPath(fm.cacheDirectory(), `bbm-liquid-${kind}.jpg`)
  try {
    if (!fm.fileExists(path)) { const q = new Request(`${ART}liquid-${kind}.jpg`), i = await q.loadImage(); if (q.response.statusCode !== 200) throw 0; fm.writeImage(path, i) }
    return fm.readImage(path)
  } catch { return null }
}
async function build(family, kind) {
  const w = new ListWidget(), r = await read()
  await alerts(r)
  w.url = panelAt(kind === 'both' ? 'today' : kind)
  w.refreshAfterDate = new Date(Date.now() + 9e5) // iOS decides the exact moment
  if (family.startsWith('accessory')) { if (r.data) lock(w, r, r.data, kind); else line(w, 'BBM Legal: no data', 13, white(1)); return w }
  const g = new LinearGradient()
  g.colors = kind === 'whatsapp' ? [new Color('#0f5a45'), new Color('#0a2030')] : [new Color('#27488f'), new Color('#0b1430')]; g.locations = [0, 1]
  g.startPoint = new Point(0, 0); g.endPoint = new Point(1, 1)
  w.backgroundGradient = g
  const picture = await background(kind)
  if (picture) w.backgroundImage = picture
  w.setPadding(14, 14, 14, 14)
  if (!r.data) { icon(w, 'building.columns.fill', 18, GOLD); w.addSpacer(8); const t = line(w, r.note, 13, INK, true); t.lineLimit = 4 }
  else (family === 'small' ? small : family === 'medium' ? medium : large)(w, r, r.data, kind)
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

// ---- The app: Today, WhatsApp and Email ----
// Names and subjects come from strangers, so the page only ever writes them as text, never as code.
const safe = (x) => JSON.stringify(x).replace(/</g, '\\u003c')
const PANEL = (first) => `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<style>
*{box-sizing:border-box;margin:0;-webkit-tap-highlight-color:transparent}
body{min-height:100vh;padding:24px 16px 130px;background:#0a1430;color:#f8faff;font:17px/1.35 -apple-system,system-ui,sans-serif;overflow-x:hidden;transition:background .6s}
body.whatsapp{background:#06251f}body.email{background:#0b1a44}
.blob{position:fixed;z-index:-1;border-radius:50%;filter:blur(38px);opacity:.75;transition:background 1s}
.blob:nth-child(1){width:95vw;height:95vw;left:-35vw;top:-18vw;background:#3b6fd8;animation:a 17s ease-in-out infinite alternate}
.blob:nth-child(2){width:80vw;height:80vw;right:-30vw;top:34vh;background:#c99a2e;animation:b 21s ease-in-out infinite alternate}
.blob:nth-child(3){width:85vw;height:85vw;left:-20vw;bottom:-20vw;background:#17815a;animation:a 25s ease-in-out infinite alternate-reverse}
.whatsapp .blob:nth-child(1){background:#1fa566}.whatsapp .blob:nth-child(2){background:#0f7f8a}.email .blob:nth-child(2){background:#7a5be0}.email .blob:nth-child(3){background:#1f7fc4}
@keyframes a{to{transform:translate(26vw,18vh) scale(1.25)}}@keyframes b{to{transform:translate(-30vw,-16vh) scale(.85)}}
.glass{position:relative;background:linear-gradient(145deg,#ffffff52,#ffffff14 32%,#ffffff0d 68%,#ffffff38);box-shadow:inset 0 0 0 1px #ffffff3d,inset 1px 1.5px 0 #ffffff9c,inset -1px -1.5px 0 #ffffff4d,0 14px 34px #0006;-webkit-backdrop-filter:blur(22px) saturate(185%) brightness(1.08);backdrop-filter:blur(22px) saturate(185%) brightness(1.08)}
header{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:18px}
h1{font:500 32px/1.1 Georgia,serif}
h2{font-size:15px;font-weight:600;color:#dbe4f5;margin:24px 4px 10px}
#site{font-size:14px;color:#dbe4f5;margin-top:4px}
a,button,input{color:inherit;font:inherit;text-decoration:none;border:0}
button,a{transition:transform .25s cubic-bezier(.3,1.6,.5,1)}button:active,a:active{transform:scale(.95)}
#refresh{flex:none;padding:12px 18px;border-radius:99px;font-weight:600}#refresh.busy{opacity:.5;pointer-events:none}
.card{border-radius:26px;padding:18px 20px}
.card p{color:#dbe4f5;font-size:15px}
.card .left{font:700 40px/1.1 ui-rounded,-apple-system,sans-serif;color:#f3d987;font-variant-numeric:tabular-nums;margin:4px 0}
.three{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin-top:12px}
.three button{border-radius:22px;padding:14px 12px;text-align:left}.three b{display:block;font:700 30px/1.1 ui-rounded,-apple-system,sans-serif}.three span{font-size:13px;color:#dbe4f5}
.acts{display:flex;flex-wrap:wrap;gap:10px;margin-top:14px}
.go{display:inline-block;padding:12px 18px;border-radius:99px;background:#f3d987;color:#14203a;font-weight:600;box-shadow:inset 0 1px 0 #fff9,0 6px 16px #0004}.go.plain{background:#ffffff2e;color:#fff}
.go.done{background:#ffffff2e;color:#9df0c0;pointer-events:none}
.switch{display:flex;align-items:center;gap:14px;width:100%;text-align:left;margin-top:12px}.switch span{flex:1}.switch small{display:block;color:#dbe4f5;font-size:14px}
.switch i{flex:none;width:54px;height:32px;border-radius:99px;background:#ffffff3d;padding:3px;transition:background .3s}.switch i:before{content:"";display:block;width:26px;height:26px;border-radius:50%;background:#fff;transition:transform .35s cubic-bezier(.3,1.5,.5,1)}
.switch[aria-checked=true] i{background:#2fbf74}.switch[aria-checked=true] i:before{transform:translateX(22px)}
input{width:100%;min-height:48px;border-radius:99px;padding:0 20px;outline:0;margin-bottom:12px}input::placeholder{color:#dbe4f5}input:focus{box-shadow:inset 0 0 0 2px #f3d987}
.chips{display:flex;gap:8px;overflow-x:auto;margin:0 -16px 14px;padding:2px 16px;scrollbar-width:none}.chips::-webkit-scrollbar{display:none}
.chips button{flex:none;min-height:44px;padding:0 16px;border-radius:99px;font-weight:600}.chips [aria-pressed=true]{background:#f3d987;color:#14203a}
ul{list-style:none;padding:0;display:grid;gap:10px}
li{border-radius:22px;overflow:hidden;animation:in .55s cubic-bezier(.16,1,.3,1) both;animation-delay:calc(var(--i)*45ms)}@keyframes in{from{opacity:0;transform:translateY(24px) scale(.97)}}
li>button{display:block;width:100%;padding:15px 18px;background:none;text-align:left}li>button:active{transform:none}
.top{display:flex;justify-content:space-between;gap:12px}.top span{overflow-wrap:anywhere}li.new .top span{font-weight:650}.top small{flex:none;color:#dbe4f5;font-size:14px}.top small.long{color:#f3d987}
li p{color:#dbe4f5;font-size:15px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}li.flag p{color:#ffc3b9}li.open p{white-space:normal}
li.flag{background:linear-gradient(145deg,#ff9b8b7a,#d2332240 45%,#ffffff2e)}
.more{display:none;padding:0 18px 18px;font-size:15px;color:#dbe4f5}li.open .more{display:block}
ul+.card,div+.card{margin-top:12px}
nav.glass{position:fixed;z-index:3;left:50%;bottom:calc(18px + env(safe-area-inset-bottom));transform:translateX(-50%);display:grid;grid-template-columns:repeat(3,1fr);width:min(380px,calc(100vw - 24px));padding:6px;border-radius:99px}
nav:before{content:"";position:absolute;left:6px;top:6px;bottom:6px;width:calc((100% - 12px)/3);border-radius:99px;background:linear-gradient(145deg,#ffffff6b,#ffffff26);box-shadow:inset 0 0 0 1px #ffffff57,inset 0 1.5px 0 #ffffffb3;transform:translateX(calc(var(--at)*100%));transition:transform .5s cubic-bezier(.3,1.35,.45,1)}
nav button{position:relative;min-height:50px;background:none;font-weight:600;font-size:15px;padding:0}nav em{font-style:normal;margin-left:5px;padding:1px 6px;border-radius:99px;background:#f3d987;color:#14203a;font-size:13px}
#said.glass{position:fixed;z-index:4;left:16px;right:16px;bottom:calc(98px + env(safe-area-inset-bottom));padding:14px 18px;border-radius:20px;text-align:center;opacity:0;transform:translateY(16px);transition:.35s;pointer-events:none;background:#0a1430ee}#said.on{opacity:1;transform:none}
:focus-visible{outline:3px solid #f3d987;outline-offset:2px}
@media (prefers-reduced-motion:reduce){*{animation:none!important;transition:none!important}}
</style>
<div class="blob"></div><div class="blob"></div><div class="blob"></div>
<header><div><h1></h1><p id="site"></p></div><a id="refresh" class="glass" href="${SITE}app-refresh">Refresh</a></header>
<main></main><p id="said" class="glass" role="status"></p><nav class="glass"></nav>
<script>
const SITE=${safe(SITE)},NAMES=${safe(NAMES)},REPLIES=${safe(REPLIES)};let r,find='',box='all',tab=${safe(first)},jump=tab==='replies';
if(['enquiries','bookings','claims'].includes(tab)){box=tab;tab='email'}if(jump)tab='whatsapp';
const $=(q)=>document.querySelector(q),el=(t,c,...x)=>{const e=document.createElement(t);if(c)e.className=c;e.append(...x.filter((k)=>k!=null&&k!==false));return e};
const press=(b,f)=>{b.onclick=f;return b},link=(words,to,c='go')=>{const a=el('a',c,words);a.href=SITE+to;return a};
const chat=(i)=>i.from==='whatsapp'||i.from==='website',some=(n,w)=>n+' '+w+(n===1?'':'s'),mails=(d)=>d.unread.enquiries+d.unread.bookings+d.unread.claims;
let quiet;function said(t){$('#said').textContent=t;$('#said').classList.add('on');clearTimeout(quiet);quiet=setTimeout(()=>$('#said').classList.remove('on'),3500)}
function left(ms){const m=Math.ceil((ms-Date.now())/6e4);return m<=0?'Now':m<60?m+' min':m<1440?Math.floor(m/60)+' h '+m%60+' min':some(Math.floor(m/1440),'day')}
function opens(li,b){b.setAttribute('aria-expanded','false');return press(b,()=>b.setAttribute('aria-expanded',li.classList.toggle('open')))}
function items(all){
 const q=find.toLowerCase().trim(),list=all.filter((i)=>!q||(i.name+' '+i.about+' '+NAMES[i.from]).toLowerCase().includes(q)),ul=el('ul');
 list.forEach((i,at)=>{
  const li=el('li','glass'+(i.new?' new':'')+(i.flag?' flag':'')),b=el('button','',el('span','top',el('span','',i.name||'No name'),el('small',i.new&&/ d$/.test(i.waited)?'long':'',i.new?i.waited:'Read')),el('p','',(i.flag==='urgent'?'Urgent: ':i.flag==='suspect'?'Suspicious: ':'')+(i.about||NAMES[i.from])));
  li.style.setProperty('--i',Math.min(at,10));
  li.append(opens(li,b),el('div','more',NAMES[i.from]+', '+i.when+(i.new?chat(i)?'. Waiting for a reply.':'. Not opened yet.':'. Already opened.')+(i.flag==='suspect'?' The sender could not be confirmed. Do not open links in it.':''),el('div','acts',link('Answer on the desk','desk/#'+(chat(i)?'whatsapp':'email')))));
  ul.append(li)});
 return list.length?ul:el('p','',q?'Nothing found':'All answered');
}
function search(draw){const i=el('input','glass');i.type='search';i.placeholder='Search names and subjects';i.setAttribute('aria-label',i.placeholder);i.value=find;const out=el('div');const go=()=>out.replaceChildren(items(draw()));i.oninput=()=>{find=i.value;go()};go();return[i,out]}
const VIEWS={
 today(d){
  const n=d.next,sw=el('button','glass card switch',el('span','','Alerts',el('small','','New messages from 07:00 to 18:00 on weekdays, urgent ones at any time, and 30 minutes before a consultation. They never show a name.')),el('i'));
  sw.setAttribute('role','switch');sw.setAttribute('aria-checked',r.alerts);press(sw,()=>{location.href=SITE+'app-alerts'});
  const big=el('p','left',n?left(n.ms):'None booked');if(n)big.dataset.ms=n.ms;
  const go=(t,words,num)=>press(el('button','glass',el('b','',num),el('span','',words)),()=>{tab=t;draw()});
  const first=d.items.filter((i)=>i.new).sort((a,b)=>(b.flag==='urgent')-(a.flag==='urgent')||(a.at<b.at?-1:1)).slice(0,4);
  return[el('section','glass card',el('p','','Next consultation'),big,n&&el('p','',n.when+', '+n.name+(n.how?', by '+n.how:'')),n&&el('div','acts',r.booked?el('span','go done','In your calendar'):link('Add to calendar','app-calendar'))),
   el('div','three',go('whatsapp','WhatsApp',d.whatsapp),go('email','Emails',mails(d)),go('whatsapp','Follow-ups',d.follow)),
   el('h2','','Answer these first'),(find='',items(first)),sw]},
 whatsapp(d){
  const ul=el('ul');ul.id='replies';
  REPLIES.forEach(([name,text],n)=>{const li=el('li','glass'),b=el('button','',el('span','top',el('span','',name)),el('p','',text));li.style.setProperty('--i',0);
   li.append(opens(li,b),el('div','more',el('div','acts',link('Open in WhatsApp','app-write?'+n),link('Copy','app-copy?'+n,'go plain'))));ul.append(li)});
  return[...search(()=>d.items.filter(chat)),d.follow>0&&el('section','glass card',el('b','',some(d.follow,'follow-up')+' due today'),el('p','','The messages are ready on the desk.'),el('div','acts',link('Send them','desk/#whatsapp'))),el('h2','','Ready replies'),ul]},
 email(d){
  const chips=el('div','chips'),n={all:mails(d),...d.unread};
  for(const k of['all','enquiries','bookings','claims']){const b=press(el('button','glass',(k==='all'?'All':NAMES[k])+' '+n[k]),()=>{box=k;draw()});b.setAttribute('aria-pressed',k===box);chips.append(b)}
  return[chips,...search(()=>d.items.filter((i)=>!chat(i)&&(box==='all'||i.from===box)))]},
};
const TABS={today:'Today',whatsapp:'WhatsApp',email:'Email'};
function draw(){
 const d=r.data;document.body.className=tab;$('#refresh').classList.remove('busy');$('h1').textContent=tab==='today'?'BBM Legal':TABS[tab]+' CRM';
 $('#site').textContent=[r.site==='up'?'Website is up':r.site==='down'?'Website is down':'No signal',r.note].filter(Boolean).join('. ');
 $('nav').style.setProperty('--at',Object.keys(TABS).indexOf(tab));
 $('nav').replaceChildren(...Object.keys(TABS).map((k)=>{const n=!d||k==='today'?0:k==='email'?mails(d):d.whatsapp,b=press(el('button','',TABS[k],n>0&&el('em','',n)),()=>{tab=k;find='';draw();scrollTo(0,0)});b.setAttribute('aria-current',k===tab?'page':'false');return b}));
 $('main').replaceChildren(...(d?VIEWS[tab](d).filter(Boolean):[]));
 if(jump&&d){jump=false;setTimeout(()=>{const h=$('#replies').previousElementSibling;scrollTo(0,h.offsetTop-20)},60)}
}
setInterval(()=>{const b=$('.left[data-ms]');if(b)b.textContent=left(+b.dataset.ms)},15000);
$('#refresh').onclick=()=>$('#refresh').classList.add('busy');
function show(x){r=x;draw()}
</script></html>`

const forPanel = (r) => ({ ...r, alerts: stored(ALERTS) === 'on', booked: Boolean(r.data && r.data.next && stored(BOOKED) === r.data.next.at),
  data: r.data && { ...r.data, next: r.data.next && { ...r.data.next, when: when(r.data.next.at), ms: +dateOf(r.data.next.at) }, items: r.data.items.map((i) => ({ ...i, when: when(i.at), waited: waited(i.at) })) } })
async function panel(r, list) {
  const v = new WebView()
  await v.loadHTML(PANEL(list))
  const js = (code) => v.evaluateJavaScript(`${code};0`)
  const show = () => js(`show(${safe(forPanel(r))})`)
  const say = (words) => js(`said(${safe(words)})`)
  const DO = {
    refresh: async () => { r = await read(); await alerts(r, true); await show() },
    alerts: async () => {
      Keychain.set(ALERTS, stored(ALERTS) === 'on' ? 'off' : 'on'); await alerts(r, true); await show()
      await say(stored(ALERTS) === 'on' ? 'Alerts are on. Allow notifications if the phone asks.' : 'Alerts are off.')
    },
    calendar: async () => {
      const n = r.data.next, e = new CalendarEvent()
      e.title = `BBM Legal consultation: ${n.name}`; e.startDate = dateOf(n.at); e.endDate = new Date(+dateOf(n.at) + 36e5); e.notes = n.how || ''
      e.calendar = await Calendar.defaultForEvents(); e.save()
      Keychain.set(BOOKED, n.at); await show(); await say('Added to your calendar for one hour.')
    },
    copy: async (n) => { Pasteboard.copy(REPLIES[n][1]); await say('Copied') },
    write: async (n) => { Safari.open(`whatsapp://send?text=${encodeURIComponent(REPLIES[n][1])}`) },
  }
  v.shouldAllowRequest = (q) => { // the page itself goes nowhere: its buttons are done here, the desk opens in Safari
    const m = q.url.match(/^https:\/\/bbm\.africa\/app-([a-z]+)(?:\?(\d+))?$/)
    if (m && DO[m[1]]) { DO[m[1]](+m[2]).catch(() => say('That did not work. Check the permission for Scriptable in Settings.')); return false }
    if (q.url.startsWith(`${SITE}desk/`)) { Safari.open(q.url); return false }
    return q.url.startsWith('about:')
  }
  await show()
  await v.present(true)
}
function summary(r) {
  if (!r.data) return r.note
  const d = r.data, u = urgentIn(d, 'both')
  return `You have ${some(d.whatsapp, 'WhatsApp request')} waiting and ${some(mails(d), 'unread email')}. ${u ? `${some(u, 'is', 'are')} urgent. ` : ''}${some(d.follow, 'follow-up')} due today. ${d.next ? `The next consultation is ${when(d.next.at).replace(/^(\d\d:)/, 'at $1')}.` : 'No consultation is booked.'}`
}

async function main() {
  const asked = String(args.widgetParameter || '').trim().toLowerCase(), kind = /what/.test(asked) ? 'whatsapp' : /mail/.test(asked) ? 'email' : 'both'
  if (config.runsInWidget || config.runsInAccessoryWidget) {
    if (!DEMO && !Keychain.contains(KEY)) { const w = new ListWidget(); line(w, 'Open Scriptable to connect', 12, INK, true).lineLimit = 3; w.setPadding(14, 14, 14, 14); w.backgroundColor = new Color('#0b1326'); Script.setWidget(w) }
    else Script.setWidget(await build(config.widgetFamily, kind))
    return
  }
  if (config.runsWithSiri) { const words = Keychain.contains(KEY) ? summary(await read()) : 'Open Scriptable to connect this phone first.'; Script.setShortcutOutput(words); Speech.speak(words); return }
  if (!Keychain.contains(KEY) && !(await key())) return
  let r = await read()
  if (r.note.startsWith('Not connected')) { Keychain.remove(KEY); if (!(await key())) return; r = await read() }
  await alerts(r, true)
  const list = args.queryParameters.list
  await panel(r, ['whatsapp', 'email', 'enquiries', 'bookings', 'claims', 'replies'].includes(list) ? list : 'today')
}
await main()
Script.complete()
