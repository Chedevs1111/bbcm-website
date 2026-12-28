// The BBM Leads Hunter screen: find, choose, send, follow up. Nothing is emailed until a member presses Send.
import { DAILY, STAGES, answerIn, ending, fill, readText, textFor, wording, TEXTS } from './leads.mjs';
import { fullDay, leadsBook, phone } from './excel.mjs';

const GAP = 20e3; // one email every 20 seconds, so that mail servers do not take it for spam
const chosen = new Set(), drafts = {};
let forty = null, wanted = '', key = 'ask', pasted = '', source = '', where = '', busy = '', stop = false, shown = {}, paint = () => {};
addEventListener('beforeunload', (e) => { if (busy) e.preventDefault(); });

export function hunter({ make, pane, button, head, say, call, change: save, get, go }) {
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
  const people = async () => {
    tell('Reading your three mailboxes\u2026');
    const found = (await call({ do: 'hunt-mail' })).people;
    let heard = 0;
    for (const p of found) { const l = s().leads.find((x) => x.email === p.email && x.asked && ['Asked', 'Said yes'].includes(x.stage)); if (l && p.at >= (l.last || l.asked) && l.heard !== p.at) { await change('POST', `leads/${l.id}/reply`, { text: p.text, at: p.at }); heard++; } }
    return { heard, found };
  };
  // Someone who may be in danger, or who asked for no email, must not get one from here.
  const fromMail = ({ found }) => found.filter((p) => !p.urgent).map((p) => ({ name: p.name, email: p.email, phone: p.phone, about: 'Wrote to us', found: 'an email you sent us' }));

  const find = pane('', make('h2', { textContent: '1. Find' }),
    make('p', { className: 'hint', textContent: '10 new law firms from across Africa for every day. They are added when this page is opened, and missed days are made up.' }),
    make('div', { className: 'acts' },
      button('Find 10 more law firms', job(async () => { const r = await firms(1); result(r, ` ${r.left.toLocaleString('en-ZA')} more are waiting on the list.`); }), true),
      button('People who emailed us', job(async () => { const r = await people(); result(await add(fromMail(r)), r.heard ? ` ${r.heard} replied.` : ''); }))),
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
      text('p', `40 South African law firms for every weekday, each with an email and a WhatsApp or cell number. No firm comes twice. ${left.toLocaleString('en-ZA')} more are waiting.`, 'hint'),
      make('div', { className: 'rows', tabIndex: 0, role: 'region', 'aria-label': 'Leads of the day' }, make('table', {}, make('thead', {}, make('tr', {}, ...['Law firm', 'Town', 'Email', 'WhatsApp or cell'].map((t) => make('th', { textContent: t, scope: 'col' })))),
        make('tbody', {}, ...rows.map((r) => make('tr', {}, text('td', r.firm), text('td', [r.town, r.province].filter(Boolean).join(', ')), text('td', r.email),
          make('td', {}, make('a', { href: `https://wa.me/27${r.number}`, target: '_blank', rel: 'noopener noreferrer', textContent: phone(r.number) }), make('small', { textContent: r.sure ? 'WhatsApp shown on their website' : 'Cell number, try WhatsApp' }))))))));
  };
  const loadDaily = async () => { forty = await call({ do: 'hunt-forty' }, { day: wanted }); drawDaily(); };
  if (forty) drawDaily(); else daily.append(make('h2', { textContent: 'Attorney leads' }), text('p', 'Getting today\u2019s 40\u2026', 'hint'));
  loadDaily().catch((e) => { if (!forty) daily.replaceChildren(make('h2', { textContent: 'Attorney leads' }), text('p', e.message, 'warn')); });

  const sample = () => s().leads.find((l) => ['New', 'Said yes'].includes(l.stage) && textFor(l) === key) ?? { name: 'Example Attorneys', found: 'your website', stage: key === 'yes' ? 'Said yes' : 'New', yes: s().today };
  const draft = () => drafts[key] ?? wording(s(), key);
  const subject = make('input', { maxLength: 150 }), words = make('textarea', { rows: 11, maxLength: 4000 }), preview = make('div', { className: 'letter' });
  const look = () => { const l = sample(); preview.textContent = `Subject: ${fill(draft().subject, l)}\n\n${fill(draft().text, l)}${ending(l)}`; };
  const load = () => { subject.value = draft().subject; words.value = draft().text; look(); };
  subject.oninput = words.oninput = () => { drafts[key] = { subject: subject.value, text: words.value }; look(); };
  const which = make('select', { 'aria-label': 'Message' }, ...Object.entries(TEXTS).map(([value, t]) => make('option', { value, textContent: t[0] })));
  which.value = key; which.onchange = () => { key = which.value; load(); }; load();
  const message = pane('', make('h2', { textContent: '2. Check the message' }), which, make('label', {}, 'Subject', subject), make('label', {}, 'Message. {name} becomes the name of the firm.', words),
    make('div', { className: 'acts' }, button('Save the message', async () => { await change('POST', 'leadtexts', { key, ...draft() }); delete drafts[key]; say('Message saved.'); })),
    make('details', {}, make('summary', { textContent: 'See the whole email' }), preview));

  async function send() {
    const all = s().leads.filter((l) => chosen.has(l.id) && l.email && ['New', 'Said yes'].includes(l.stage));
    if (Object.keys(drafts).length) throw new Error('Save the message first.');
    if (!all.length) throw new Error('Tick the leads to email first.');
    const asks = all.filter((l) => l.stage === 'New').length;
    if (!confirm(`Send ${all.length} email${all.length === 1 ? '' : 's'} from enquiries@bbm.africa? ${asks} ask${asks === 1 ? 's' : ''} permission for the first and only time. One goes out every 20 seconds, so keep this page open.`)) return;
    let done = 0;
    for (const l of all) {
      if (stop) break;
      if (done) await new Promise((r) => { setTimeout(r, GAP); });
      if (stop) break;
      tell(`Sending ${done + 1} of ${all.length}: ${l.name || l.email}`);
      const t = wording(s(), textFor(l));
      let at; // the server's clock, so that a reply is never missed because this computer's clock is wrong
      try { ({ at } = await call({ do: 'hunt-send' }, { id: l.id, subject: fill(t.subject, l), text: fill(t.text, l) })); } catch (e) { if (e.status !== 409) { say(`Stopped after ${done}. ${e.message}`); return; } }
      await change('POST', `leads/${l.id}/sent`, { at }); chosen.delete(l.id); done++;
    }
    say(`${done} email${done === 1 ? '' : 's'} sent.`);
  }

  const act = (l, what, done) => async () => { await change('POST', `leads/${l.id}/${what}`); if (done) say(done); };
  function card(l) {
    const can = l.email && ['New', 'Said yes'].includes(l.stage);
    const tick = can && make('input', { type: 'checkbox', checked: chosen.has(l.id), 'aria-label': `Email ${l.name || l.email}`, onchange: (e) => { if (e.target.checked) chosen.add(l.id); else chosen.delete(l.id); drawBar(); } });
    const tel = l.phone && make('a', { href: `tel:${l.phone.replace(/[^\d+]/g, '')}`, textContent: l.phone });
    const web = /^https?:\/\//i.test(l.site) && make('a', { href: l.site, target: '_blank', rel: 'noopener noreferrer', textContent: 'Website' });
    return pane('item', make('label', { className: 'task' }, tick, make('b', { textContent: l.name || l.email || 'No name' })), l.place && text('p', l.place), l.email && text('p', l.email), tel && make('p', {}, tel), web && make('p', {}, web), !l.email && text('p', 'No email found. Phone only.'),
      l.reply && make('div', { className: 'letter', textContent: l.reply }), l.reply && answerIn(l.reply) === 'yes' && l.stage === 'Replied' && text('p', 'This looks like a yes. Read it, then confirm.'),
      l.stage === 'Asked' && text('p', `Asked on ${l.asked.slice(0, 10)}`), l.yes && text('p', `Said yes on ${l.yes}${l.last ? `, last email ${l.last.slice(0, 10)}` : ''}`),
      make('div', { className: 'acts' },
        ['Asked', 'Replied'].includes(l.stage) && button('Said yes', act(l, 'yes', 'You may now send follow-ups to this lead.'), l.stage === 'Replied'),
        ['Asked', 'Replied', 'Said yes'].includes(l.stage) && button('Said no', act(l, 'no', 'We will not write to this address again.')),
        ['Replied', 'Said yes'].includes(l.stage) && button('Make a client enquiry', act(l, 'client', 'Added to the enquiries on the WhatsApp CRM tab.')),
        l.stage === 'New' && button('Remove', async () => { chosen.delete(l.id); await change('DELETE', `leads/${l.id}`); })));
  }
  function drawBar() {
    const n = [...chosen].filter((id) => s().leads.some((l) => l.id === id)).length, sentToday = s().leads.filter((l) => [l.asked, l.last].some((d) => d?.startsWith(s().today))).length;
    const ready = waiting().filter((l) => l.email).slice(0, 10);
    bar.replaceChildren(make('div', { className: 'bar' }, make('h2', { textContent: '3. Choose and send' }), text('p', `${sentToday} of ${DAILY} emails used today`, 'hint'),
      busy ? button('Stop', () => { stop = true; }) : button('Tick the next 10', () => { ready.forEach((l) => chosen.add(l.id)); paint(); }),
      button(`Send to ${n} chosen`, job(send), true)));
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
  // The first visit of the day brings in the day's firms and any replies.
  if (!busy) job(async () => { const r = await firms(0); if (r.added) say(`${r.added} new law firms were added today.`); const p = await people(); if (p.heard) say(`${p.heard} lead${p.heard === 1 ? '' : 's'} replied.`); })().catch((e) => say(e.message));
  return [head('BBM Leads Hunter', 'Find law firms, ask permission once, and follow up with those who say yes.', make('a', { href: '/presentation/leads.html', target: '_blank', rel: 'noopener', textContent: 'Watch how it works' }), search), make('div', { className: 'grid' }, daily, find, message), pane('sender', bar), board,
    make('p', { className: 'note', textContent: `The law (POPIA) allows one email to ask permission. Marketing goes only to those who say yes. ${s().never.length} address${s().never.length === 1 ? '' : 'es'} said no and will never be emailed from here. Business details: Overture Maps Foundation and OpenStreetMap contributors.` })];
}
