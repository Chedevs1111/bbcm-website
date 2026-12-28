// The BBM Leads Hunter screen: the pipeline, its agents, the daily report and the leads themselves.
// A member approves the words; pipeline.php on the server sends the emails, also when no screen is open.
import { DAILY, STAGES, answerIn, canChat, canWrite, chatEnding, chatFor, ending, fill, readText, registryFresh, textFor, wording, TEXTS } from './leads.mjs';
import { fullDay, leadsBook, phone } from './excel.mjs';
import { reportPanes } from './report.js';

const chosen = new Set();
let forty = null, agents = null, wanted = '', pasted = '', source = '', where = '', busy = '', stop = false, shown = {}, paint = () => {};
addEventListener('beforeunload', (e) => { if (busy) e.preventDefault(); });
/** The minute check found a newer desk: show it without touching what someone is typing. */
export const repaint = () => paint();

export function hunter({ make, pane, button, head, say, call, change: save, reload, get, go, toWhatsApp }) {
  const change = async (...what) => { const r = await save(...what); paint(); return r; };
  const s = get, waiting = () => s().leads.filter((l) => l.stage === 'New');
  const text = (tag, content, className = '') => make(tag, { textContent: content, className });
  const status = make('p', { className: 'hint', 'aria-live': 'polite' }), bar = make('div', {}), board = make('div', { id: 'board' });
  const tell = (t) => { busy = t; paint(); };
  /** One long job at a time; the button that started it may be gone from the screen when it ends. */
  const job = (work) => async () => { if (busy) throw new Error('Please wait until this is done.'); stop = false; try { await work(); } finally { busy = ''; paint(); } };

  async function add(items) { return items.length ? change('POST', 'leads', { items }) : { added: 0, known: 0 }; }
  const result = (r, more = '') => say(`${r.added} new lead${r.added === 1 ? '' : 's'}${r.known ? `, ${r.known} already known` : ''}.${more}`);

  /** The server keeps a batch until it hears that it was saved here. */
  const firms = async (more) => {
    let added = 0, known = 0, r;
    do {
      tell('Finding law firms\u2026');
      r = await call({ do: 'hunt-today' }, { more }); more = 0;
      const n = await add(r.leads); added += n.added; known += n.known;
      if (r.leads.length) await call({ do: 'hunt-today' }, { took: 1 });
    } while (r.owed > 0 && !stop);
    return { added, known, left: r.left };
  };
  const people = async () => { tell('Reading your three mailboxes\u2026'); return (await call({ do: 'hunt-mail' })).people; };
  // Someone who may be in danger, or who asked for no email, must not get one from here.
  const fromMail = (found) => found.filter((p) => !p.urgent).map((p) => ({ name: p.name, email: p.email, phone: p.phone, about: 'Wrote to us', found: 'an email you sent us' }));

  const find = make('details', { className: 'pane part full', open: Boolean(pasted) }, make('summary', {}, make('h2', { textContent: 'Find more leads' }), make('small')),
    make('p', { className: 'hint', textContent: '10 more law firms from across Africa for every day. They are added when this page is opened, and missed days are made up.' }),
    make('div', { className: 'acts' },
      button('Find 10 more law firms', job(async () => { const r = await firms(1); result(r, ` ${r.left.toLocaleString('en-ZA')} more are waiting on the list.`); }), true),
      button('People who emailed us', job(async () => { result(await add(fromMail(await people()))); }))),
    make('details', { open: Boolean(pasted) }, make('summary', { textContent: 'Add your own' }),
      make('label', {}, 'Paste websites, emails, numbers or a whole list, one business on each line', make('textarea', { value: pasted, rows: 5, placeholder: 'Example Attorneys, info@example.co.za, 012 345 6789\nwww.example.co.za', oninput: (e) => { pasted = e.target.value; } })),
      make('label', {}, 'Where did you find them? The email must say so.', make('input', { value: source, maxLength: 100, placeholder: 'For example: the Legal Practice Council directory', oninput: (e) => { source = e.target.value; } })),
      make('div', { className: 'acts' }, button('Add these', job(async () => {
        if (!source.trim()) throw new Error('Say where you found them first.');
        const { leads, sites } = readText(pasted, source.trim()); let failed = 0;
        if (!leads.length && !sites.length) throw new Error('There is no email, number or website in that text.');
        for (const [i, w] of sites.entries()) { if (stop) break; tell(`Reading website ${i + 1} of ${sites.length}\u2026`); try { const r = await call({ do: 'hunt-site' }, { url: w.site }); if (r.email || r.phone) leads.push({ ...w, ...r, name: w.name || r.name, phone: r.phone || w.phone }); else failed++; } catch { failed++; } }
        const r = await add(leads); pasted = ''; result(r, failed ? ` ${failed} website${failed === 1 ? '' : 's'} showed no contact details.` : ''); go();
      })))), status);

  // The day's 40 South African firms. The server picks them; the Excel file is made here.
  const daily = pane('full forty');
  const drawDaily = () => {
    const { day, days, rows, left } = forty, choose = make('select', { 'aria-label': 'Day' }, ...days.map((d) => make('option', { value: d, textContent: fullDay(d) })));
    choose.value = day; choose.onchange = () => { wanted = choose.value; loadDaily().catch((e) => say(e.message)); };
    daily.replaceChildren(make('div', { className: 'bar' }, make('h2', { textContent: `${rows.length} attorney leads` }), choose,
      button('Download Excel file', () => { const f = leadsBook(rows, day), a = make('a', { download: f.name, href: URL.createObjectURL(new Blob([f.bytes], { type: f.type })) }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); say(`${rows.length} leads saved as ${f.name}`); }, true)),
      text('p', `40 South African law firms for every weekday, each with an email and a WhatsApp or cell number. No firm comes twice. ${left.toLocaleString('en-ZA')} more are ready, enough for ${Math.floor(left / 40)} weekday${Math.floor(left / 40) === 1 ? '' : 's'}.`, 'hint'),
      make('div', { className: 'acts' }, button('Find more firms now', job(async () => { say('Reading websites. This takes about 20 seconds.'); const r = await call({ do: 'hunt-scout' }, {}); await loadDaily(); say(`${r.read} firms checked, ${r.found} new leads found.`); })), text('small', forty.waiting ? `The Scout agent checks ${forty.waiting.toLocaleString('en-ZA')} more listed firms by itself, day and night.` : 'The Scout agent has checked every listed firm.', 'hint')),
      make('div', { className: 'rows', tabIndex: 0, role: 'region', 'aria-label': 'Leads of the day' }, make('table', {}, make('thead', {}, make('tr', {}, ...['Law firm', 'Town', 'Email', 'WhatsApp or cell'].map((t) => make('th', { textContent: t, scope: 'col' })))),
        make('tbody', {}, ...rows.map((r) => make('tr', {}, text('td', r.firm), text('td', [r.town, r.province].filter(Boolean).join(', ')), text('td', r.email),
          make('td', {}, make('a', { href: `https://wa.me/27${r.number}`, target: '_blank', rel: 'noopener noreferrer', textContent: phone(r.number) }), make('small', { textContent: r.sure ? 'WhatsApp shown on their website' : 'Cell number, try WhatsApp' }))))))));
  };
  const loadDaily = async () => { forty = await call({ do: 'hunt-forty' }, { day: wanted }); drawDaily(); };
  if (forty) drawDaily(); else daily.append(make('h2', { textContent: 'Attorney leads' }), text('p', 'Getting today\u2019s 40\u2026', 'hint'));
  loadDaily().catch((e) => { if (!forty) daily.replaceChildren(make('h2', { textContent: 'Attorney leads' }), text('p', e.message, 'warn')); });

  // ---- The email window: one lead or many, personal or the standard words ----
  const write = (leads) => {
    const kinds = [...new Set(leads.map(textFor))], many = leads.length > 1;
    if (!leads.length) throw new Error('Tick the leads to email first.');
    if (kinds.length > 1) throw new Error('These leads need different messages. Choose leads from one column, and of one kind, at a time.');
    const key = kinds[0], std = wording(s(), key), start = many ? std : { subject: fill(std.subject, leads[0]), text: fill(std.text, leads[0]) }; let at = 0;
    const subject = make('input', { maxLength: 150, value: start.subject }), words = make('textarea', { rows: 12, maxLength: 4000, value: start.text }), preview = make('div', { className: 'letter' }), whose = make('p', { className: 'hint' });
    const look = () => { const l = leads[at]; whose.textContent = many ? `Email ${at + 1} of ${leads.length}: ${l.name || l.email}` : `To ${l.email}`; preview.textContent = `Subject: ${fill(subject.value, l)}\n\n${fill(words.value, l)}${ending(l)}`; };
    const turn = (n) => button(n < 0 ? 'Previous' : 'Next', () => { at = (at + n + leads.length) % leads.length; look(); });
    subject.oninput = words.oninput = look; look();
    const box = make('dialog', { className: 'compose', 'aria-label': 'Write an email' });
    const close = () => { box.close(); box.remove(); };
    box.oncancel = (e) => { if (subject.value !== start.subject || words.value !== start.text) { e.preventDefault(); if (confirm('Leave this email? What you typed is not kept.')) close(); } };
    box.append(make('div', { className: 'bar' }, make('h2', { textContent: many ? `Email ${leads.length} law firms` : `Email ${leads[0].name || leads[0].email}` }), button('Close', () => { if ((subject.value === start.subject && words.value === start.text) || confirm('Leave this email? What you typed is not kept.')) close(); })),
      make('div', { className: 'grid' },
        make('div', {}, text('p', TEXTS[key][0], 'hint'), make('label', {}, 'Subject', subject), make('label', {}, many ? 'Message. {name} and {town} become those of each firm.' : 'Message. Change anything you like for this firm.', words),
          many && make('div', { className: 'acts' }, button('Keep as the standard message', async () => { await change('POST', 'leadtexts', { key, subject: subject.value, text: words.value }); say('Saved. The agents use these words too.'); }))),
        make('div', {}, make('b', { textContent: 'This is what they get' }), whose, preview, many && make('div', { className: 'acts' }, turn(-1), turn(1)))),
      make('div', { className: 'acts end' }, button(many ? `Send to ${leads.length} firms` : 'Send', async () => {
        await change('POST', 'queue', { items: leads.map((l) => ({ id: l.id, subject: fill(subject.value, l), text: fill(words.value, l) })) });
        leads.forEach((l) => chosen.delete(l.id)); close(); await work();
        const left = s().leads.filter((l) => l.queue).length;
        say(!agents.open ? 'Approved. Emails go out on working days from 08:00 to 17:00.' : left ? `Sending. ${left} still to go, one every 5 minutes. You can close this page.` : 'Sent.');
      }, true)));
    document.body.append(box); box.showModal(); subject.focus();
  };

  // ---- The agents and the report ----
  /** Lets the agents on the server do one round now, and shows what changed. */
  const work = async () => { agents = await call({ do: 'agents' }, {}); await reload(); paint(); drawAgents(); drawReport(); };
  const team = pane('team');
  const drawAgents = () => {
    const p = s().pipeline, fresh = registryFresh(p.registry, s().today);
    const row = (key, name, what) => {
      const i = make('input', { type: 'checkbox', checked: p[key], onchange: async () => { i.disabled = true; try { await change('POST', 'pipeline', { key, value: i.checked }); } catch (e) { say(e.message); } drawAgents(); } });
      return make('label', { className: 'switch' }, make('span', {}, name, make('small', { textContent: what })), i);
    };
    const date = make('input', { type: 'date', value: p.registry, max: s().today, 'aria-label': 'Date of the last check' });
    team.replaceChildren(...[make('h2', { textContent: 'Your agents' }),
      row('add', 'Finder', 'Adds 40 South African law firms to the pipeline each weekday morning'),
      make('div', { className: 'switch' }, make('span', {}, 'Scout', make('small', { textContent: 'Finds new firms day and night: reads their websites for an email and a cell number' })), text('span', 'Always on', 'ok')),
      row('ask', 'Sender', `Asks new South African firms for permission by itself, up to ${DAILY} messages a day in all`),
      row('follow', 'Follow-up', 'Writes to those who said yes: at once, after 4 days and after 7 more. It stops when they answer'),
      make('div', { className: 'switch' }, make('span', {}, 'Inbox', make('small', { textContent: 'Puts each answer on its firm. A no is final at once; you confirm each yes' })), text('span', 'Always on', 'ok')),
      row('report', 'Reporter', 'Reports what was sent and received, each weekday at 18:00'),
      make('div', { className: 'switch' }, make('span', {}, 'Opt-Out Registry', make('small', {}, fresh ? `Checked on ${p.registry}. Check again within 30 days. ` : 'The Sender and Follow-up agents wait until your list was checked in the last 30 days. ', make('a', { href: 'https://thencc.org.za/', target: '_blank', rel: 'noopener noreferrer', textContent: 'National Consumer Commission' }))),
        make('div', { className: 'inline' }, date, button('Save', async () => { await change('POST', 'pipeline', { key: 'registry', value: date.value }); drawAgents(); say('Saved.'); }))),
      agents && text('p', agents.timer ? `The agents last worked at ${agents.timer.slice(11)} on ${agents.timer.slice(0, 10)}, also while this page is closed.` : 'The timer on the server has not run yet.', agents.timer ? 'hint' : 'warn'),
      ...(agents?.wrong ?? []).map((w) => text('p', w, 'warn'))].filter(Boolean));
  };
  // ---- WhatsApp to one firm or many ----
  /** By hand the desk opens each chat with its words ready, one press per firm. Connected, the server writes to those who said yes. */
  const chat = (leads) => {
    const kinds = [...new Set(leads.map(chatFor))], many = leads.length > 1;
    if (!leads.length) throw new Error('Tick the firms first. They need a cell number.');
    if (kinds.length > 1) throw new Error('New firms and firms that said yes need different messages. Choose from one column at a time.');
    const key = kinds[0], start = wording(s(), key).text, on = agents?.wa.on && key === 'chatYes'; let at = 0;
    const words = make('textarea', { rows: 9, maxLength: 1500, value: start }), preview = make('div', { className: 'letter' }), whose = make('p', { className: 'hint' }), acts = make('div', { className: 'acts end' });
    const box = make('dialog', { className: 'compose', 'aria-label': 'Write a WhatsApp' }), close = () => { box.close(); box.remove(); };
    const message = (l) => `${fill(words.value, l)}${chatEnding(l)}`;
    const look = () => {
      const l = leads[at];
      if (!l) { close(); say(many ? 'That was the last one.' : 'Marked as sent.'); return; }
      whose.textContent = `${many ? `${at + 1} of ${leads.length}: ` : ''}${l.name || 'No name'}, ${l.phone}`; preview.textContent = message(l);
      acts.replaceChildren(...[many && button('Skip', () => { at++; look(); }),
        button(many ? `Open WhatsApp ${at + 1} of ${leads.length}` : 'Open WhatsApp', async () => { await toWhatsApp(l.phone, message(l), async () => { await call({ do: 'wa-hand' }, { id: l.id }); await reload(); }); chosen.delete(l.id); paint(); at++; look(); }, true)].filter(Boolean));
    };
    words.oninput = () => look(); look();
    box.append(make('div', { className: 'bar' }, make('h2', { textContent: many ? `WhatsApp ${leads.length} law firms` : `WhatsApp ${leads[0].name || leads[0].phone}` }), button('Close', close)),
      make('div', { className: 'grid' },
        make('div', {}, make('label', {}, 'Message. {name} and {town} become those of each firm.', words), make('div', { className: 'acts' }, button('Keep as the standard message', async () => { await change('POST', 'leadtexts', { key, subject: '', text: words.value }); say('Saved.'); })),
          key === 'chat' && text('p', 'WhatsApp expects permission before a business writes first. If firms report or block you, WhatsApp can close your number. A first question by email is safer.', 'warn')),
        make('div', {}, make('b', { textContent: 'This is what they get' }), whose, preview, text('p', 'WhatsApp opens with the message ready. Press send there, then come back here for the next one.', 'hint'))), acts);
    if (on) box.append(make('div', { className: 'bar end' }, text('p', 'Or let the desk send it, in the words Meta approved, one every 5 minutes in office hours.', 'hint'), button(many ? `Let the desk send all ${leads.length}` : 'Let the desk send it', async () => {
      await change('POST', 'queue', { items: leads.map((l) => ({ id: l.id, via: 'whatsapp' })) }); leads.forEach((l) => chosen.delete(l.id)); close(); await work(); say('Approved. You can close this page.');
    }, true)));
    document.body.append(box); box.showModal(); words.focus();
  };

  const panes = reportPanes({ make, pane, button, say, call }), report = panes.report, drawReport = () => panes.draw(agents);

  const act = (l, what, done) => async () => { await change('POST', `leads/${l.id}/${what}`); if (done) say(done); };
  function card(l) {
    const can = canWrite(l) && !l.queue, talk = canChat(l) && !l.queue;
    const tick = (can || talk) && make('input', { type: 'checkbox', checked: chosen.has(l.id), 'aria-label': `Choose ${l.name || l.email || l.phone}`, onchange: (e) => { if (e.target.checked) chosen.add(l.id); else chosen.delete(l.id); drawBar(); } });
    const tel = l.phone && make('a', { href: `tel:${l.phone.replace(/[^\d+]/g, '')}`, textContent: l.phone });
    const web = /^https?:\/\//i.test(l.site) && make('a', { href: l.site, target: '_blank', rel: 'noopener noreferrer', textContent: 'Website' });
    return pane('item', make('label', { className: 'task' }, tick, make('b', { textContent: l.name || l.email || 'No name' })), l.place && text('p', l.place), l.email && text('p', l.email), tel && make('p', {}, tel), web && make('p', {}, web), !l.email && text('p', 'No email found. Phone only.'),
      l.queue && text('p', 'Waiting to be sent', 'ok'), l.error && text('p', `Not sent. ${l.error}`, 'warn'),
      l.reply && make('div', { className: 'letter', textContent: l.reply }), l.reply && answerIn(l.reply) === 'yes' && l.stage === 'Replied' && text('p', 'This looks like a yes. Read it, then confirm.'),
      l.stage === 'Asked' && text('p', `Asked on ${l.asked.slice(0, 10)}`), l.yes && text('p', `Said yes on ${l.yes}${l.last ? `, last message ${l.last.slice(0, 10)}` : ''}`),
      make('div', { className: 'acts' },
        can && button('Write email', () => write([l])), talk && button('WhatsApp', () => chat([l])), l.queue && button('Do not send', act(l, 'unqueue', 'It will not be sent.')),
        ['Asked', 'Replied'].includes(l.stage) && button('Said yes', act(l, 'yes', 'You may now send follow-ups to this lead.'), l.stage === 'Replied'),
        ['Asked', 'Replied', 'Said yes'].includes(l.stage) && button('Said no', act(l, 'no', 'We will not write to this address again.')),
        ['Replied', 'Said yes'].includes(l.stage) && button('Make a client enquiry', act(l, 'client', 'Added to the enquiries on the WhatsApp CRM tab.')),
        l.stage === 'New' && button('Remove', async () => { chosen.delete(l.id); await change('DELETE', `leads/${l.id}`); })));
  }
  const tiles = make('div', { className: 'stats' });
  function drawBar() {
    const all = s().leads, ticked = all.filter((l) => chosen.has(l.id) && !l.queue), picked = ticked.filter(canWrite), talk = ticked.filter(canChat), count = (f) => all.filter(f).length;
    const sent = count((l) => [l.asked, l.last].some((d) => d?.startsWith(s().today))), ready = waiting().filter((l) => l.email && !l.queue && textFor(l) === 'ask').slice(0, 10);
    tiles.replaceChildren(...[[`${sent} of ${DAILY}`, 'messages sent today'], [count((l) => l.queue), 'waiting to be sent'], [count((l) => l.stage === 'Replied'), 'replies for you to read'], [count((l) => l.stage === 'Said yes'), 'said yes']].map(([n, t]) => pane('tile', make('b', { textContent: n }), text('span', t))));
    bar.replaceChildren(make('div', { className: 'bar' }, make('h2', { textContent: 'Pipeline' }), text('p', busy || 'Tick the firms, then choose email or WhatsApp. You see each message before it goes.', 'hint'),
      busy ? button('Stop', () => { stop = true; }) : button('Tick the next 10', () => { ready.forEach((l) => chosen.add(l.id)); paint(); }),
      button(talk.length ? `WhatsApp (${talk.length})` : 'WhatsApp', () => chat(talk)), button(picked.length ? `Email (${picked.length})` : 'Email', () => write(picked), true)));
  }
  paint = () => {
    status.textContent = busy;
    drawBar();
    const word = where.toLowerCase();
    board.replaceChildren(...STAGES.map((stage) => {
      const all = s().leads.filter((l) => l.stage === stage && (!word || `${l.name} ${l.place} ${l.email} ${l.phone}`.toLowerCase().includes(word))), top = shown[stage] ?? 20;
      return make('div', { className: 'col' }, make('h3', { textContent: `${stage} (${all.length})` }), ...all.slice(0, top).map(card), all.length > top && button('Show more', () => { shown[stage] = top + 20; paint(); }));
    }));
  };
  const search = make('input', { type: 'search', placeholder: 'Search a name, city or country', 'aria-label': 'Search leads', value: where, oninput: (e) => { where = e.target.value; paint(); } });
  paint();
  drawAgents(); if (agents) drawReport(); 
  // Opening the page lets the agents work at once, and brings in the day's firms from the rest of Africa.
  if (!busy) job(async () => { await work(); const r = await firms(0); if (r.added) say(`${r.added} new law firms were added today.`); })().catch((e) => say(e.message));
  return [head('BBM Leads Hunter', 'Your pipeline of law firms: ask permission once, and follow up with those who say yes.', make('a', { href: 'show.php/leads.html', target: '_blank', rel: 'noopener', textContent: 'Watch how it works' }), search), tiles, pane('sender', bar), board, make('div', { className: 'grid' }, team, report, daily, find),
    make('p', { className: 'note', textContent: `The law (POPIA) allows one message to ask permission. Marketing goes only to those who say yes. ${s().never.length} address${s().never.length === 1 ? '' : 'es and numbers'} said no and will never be written to from here. The Consumer Protection Act also asks direct marketers to register with the National Opt-Out Registry. Business details: Overture Maps Foundation and OpenStreetMap contributors.` })];
}
