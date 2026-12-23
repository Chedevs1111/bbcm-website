// BBM Legal widget for the Scriptable app on iPhone.
// It reads a short summary from the members' desk with this phone's own key. It cannot send, change or open anything.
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
  const r = to.addStack(); r.centerAlignContent(); r.url = `${SITE}desk/#${i.from === 'whatsapp' || i.from === 'website' ? 'whatsapp' : 'email'}`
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
  p.layoutVertically()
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
  const p = pane(b, [8, 12, 8, 12]); p.layoutVertically(); p.size = new Size(118, 0)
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
  w.url = `${SITE}desk/`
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

// ---- In the app: add the key once, then look at each size ----
async function key() {
  const a = new Alert()
  a.title = 'Connect this phone'; a.message = 'On the desk, open Settings, then Phone widget, and make a key. Paste it here.'
  a.addSecureTextField('Key'); a.addAction('Connect'); a.addCancelAction('Cancel')
  if (await a.presentAlert() !== 0) return false
  Keychain.set(KEY, a.textFieldValue(0).trim())
  if ((await read()).note.startsWith('Not connected')) { Keychain.remove(KEY); const b = new Alert(); b.title = 'That key did not work'; b.message = 'Make a new key on the desk and try again.'; b.addAction('OK'); await b.presentAlert(); return false }
  return true
}
async function main() {
  if (config.runsInWidget || config.runsInAccessoryWidget) {
    if (!DEMO && !Keychain.contains(KEY)) { const w = new ListWidget(); line(w, 'Open Scriptable to connect', 12, INK, true).lineLimit = 3; w.setPadding(14, 14, 14, 14); w.backgroundColor = new Color('#0b1326'); Script.setWidget(w) }
    else Script.setWidget(await build(config.widgetFamily))
    return
  }
  if (!Keychain.contains(KEY) && !(await key())) return
  const m = new Alert(); m.title = 'BBM Legal widget'
  for (const x of ['Small', 'Medium', 'Large', 'Change the key']) m.addAction(x)
  m.addCancelAction('Close')
  const n = await m.presentSheet()
  if (n === 3) await key()
  else if (n >= 0) { const size = ['small', 'medium', 'large'][n]; await (await build(size))[`present${size[0].toUpperCase()}${size.slice(1)}`]() }
}
await main()
Script.complete()
