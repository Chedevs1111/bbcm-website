// The daily report and the WhatsApp connection. The leads screen and the WhatsApp screen both show them.
import { fullDay } from './excel.mjs';

const HOOK = 'https://bbm.africa/desk/api.php?do=hook';
let which = '', approved = null, last = null;

export function reportPanes({ make, pane, button, say, call }) {
  const text = (tag, content, className = '') => make(tag, { textContent: content, className });
  const report = pane('', make('h2', { textContent: 'Daily report' }), text('p', 'Counting\u2026', 'hint')), link = pane('full', make('h2', { textContent: 'WhatsApp connection' }));
  const copy = (label, words) => button(label, async () => { await navigator.clipboard.writeText(words); say('Copied.'); });
  const out = (href, words) => make('a', { href, target: '_blank', rel: 'noopener noreferrer', textContent: words });
  const set = async (body, done) => { const a = await call({ do: 'whatsapp' }, body); if (a.approved) approved = a.approved; draw(a); say(done); };

  function draw(agents) {
    last = agents;
    const days = Object.keys(agents.reports), r = agents.reports[which], words = r ? r.short : agents.today, wa = agents.wa;
    const choose = make('select', { 'aria-label': 'Report', onchange: () => { which = choose.value; draw(agents); } }, make('option', { value: '', textContent: 'Today so far' }), ...days.map((d) => make('option', { value: d, textContent: fullDay(d) }))); choose.value = r ? which : '';
    report.replaceChildren(...[make('div', { className: 'bar' }, make('h2', { textContent: 'Daily report' }), choose), make('div', { className: 'letter', textContent: words, tabIndex: 0 }),
      r && text('p', `Email: ${r.email}. WhatsApp: ${r.whatsapp}.`, 'hint'),
      text('p', wa.on ? `Each weekday at 18:00 it goes to the WhatsApp number ending in ${wa.to}, and by email.` : 'Each weekday at 18:00 it goes to enquiries@bbm.africa. It also goes to WhatsApp by itself once WhatsApp is connected.', wa.on ? 'ok' : 'hint'),
      make('div', { className: 'acts' }, make('a', { className: 'do main', href: `https://wa.me/?text=${encodeURIComponent(words)}`, target: '_blank', rel: 'noopener noreferrer', textContent: 'Send on WhatsApp' }), copy('Copy', words), wa.on && button('Send a test by itself', () => set({ test: 1 }, 'The test was sent. Look at WhatsApp.')))].filter(Boolean));

    if (wa.on) {
      link.replaceChildren(...[make('h2', { textContent: 'WhatsApp connection' }), text('p', `Connected${wa.from ? ` as ${wa.from}` : ''}. The desk sends by itself.`, 'ok'),
        text('p', wa.heard ? `The last WhatsApp came in on ${wa.heard}.` : 'No WhatsApp has come in yet. To receive them, open your app at Meta, choose WhatsApp, Configuration, and paste these two. Then subscribe to "messages".', 'hint'),
        !wa.heard && make('div', {}, make('div', { className: 'letter', textContent: `${HOOK}\n${wa.verify}` }), make('div', { className: 'acts' }, copy('Copy the callback URL', HOOK), copy('Copy the verify token', wa.verify))),
        approved && make('ul', { className: 'list' }, ...Object.entries({ bbm_daily_report: 'Daily report', bbm_follow_up: 'Follow-up after 24 hours', bbm_lead_update: 'Message to firms that said yes' }).map(([k, name]) => make('li', {}, `${name}: ${{ APPROVED: 'approved', PENDING: 'Meta is still checking it', REJECTED: 'refused by Meta' }[approved[k]] ?? 'not found at Meta'}`))),
        make('div', { className: 'acts' }, button('Has Meta approved the messages?', () => set({ approved: 1 }, 'Checked.')), button('Disconnect', async () => { if (confirm('Stop sending and receiving WhatsApps from the desk?')) await set({ off: 1 }, 'Disconnected.'); }))].filter(Boolean));
      return;
    }
    const box = (label, props = {}) => { const i = make('input', { autocomplete: 'off', ...props }); return [make('label', {}, label, i), i]; };
    const [l1, to] = box('WhatsApp number that gets the report', { type: 'tel' }), [l2, number] = box('Phone number ID', { inputMode: 'numeric' }), [l3, account] = box('WhatsApp Business account ID', { inputMode: 'numeric' }), [l4, token] = box('Access token', { type: 'password' }), [l5, secret] = box('App secret', { type: 'password' });
    link.replaceChildren(make('h2', { textContent: 'WhatsApp connection' }), text('p', 'Not connected. Everything works by hand: the desk writes the message, and you press send in WhatsApp.', 'hint'),
      make('details', {}, make('summary', { textContent: 'Connect it, so that it sends and receives by itself' }),
        make('ol', {}, make('li', {}, 'Open an account at ', out('https://developers.facebook.com/documentation/business-messaging/whatsapp/get-started', 'Meta for Developers'), ', make an app and add WhatsApp.'),
          text('li', 'Add a phone number. Use a new number: one that is in the WhatsApp Business app now must first leave that app.'), text('li', 'In Business settings, make a system user and a token with whatsapp_business_messaging and whatsapp_business_management.'), text('li', 'Fill in the five boxes. The desk then writes the three messages that Meta must approve.')),
        l1, l2, l3, l4, l5, text('p', 'The token and the secret are kept on the server and are never shown again.', 'hint'),
        make('div', { className: 'acts' }, button('Connect', () => set({ to: to.value, number: number.value, account: account.value, token: token.value, secret: secret.value }, 'Connected. Now paste the callback URL at Meta.'), true))));
  }
  if (last) draw(last); // at once, until fresh numbers come
  return { report, link, draw };
}
