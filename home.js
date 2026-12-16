// Home page only. Loaded after site.js, which defines $.

// ---- Property guide ----
const STEPS = {
  start: { q: 'What kind of marriage do you have?', o: [['Civil marriage in South Africa', 'anc'], ['Customary marriage', 'custom'], ['Married in another country', 'abroad']] },
  anc: { q: 'Did you sign an antenuptial contract before the wedding?', o: [['Yes', 'accrual'], ['No', 'community'], ["I'm not sure", 'unsure']] },
  accrual: { q: 'Does the contract exclude the accrual system?', o: [['Yes, it excludes accrual', 'without'], ['No, accrual applies', 'with'], ["I'm not sure", 'unsure']] },
  community: { a: 'Probably in community of property', t: 'You usually share one joint estate, including debts, and each of you is entitled to half.' },
  with: { a: 'Probably out of community, with accrual', t: 'You each keep your own estate, but the growth during the marriage is usually shared when it ends.' },
  without: { a: 'Probably out of community, without accrual', t: 'You each usually keep what is yours. In some marriages a court can still order a fair transfer of assets.' },
  custom: { a: 'It depends on your marriage', t: 'A customary marriage with one wife is often in community of property. Where there is more than one wife, or a contract, the position can differ.' },
  abroad: { a: "Another country's law may apply", t: 'A 2026 judgment changed how South African courts choose which country\'s property rules apply, so older advice may be out of date. Bring your foreign marriage certificate.' },
  unsure: { a: "That's fine, we can find out", t: 'Antenuptial contracts are registered at the Deeds Office, so a copy can usually be traced. Bring your marriage certificate.' },
};
const ask = $('#ask');
const make = (tag, text, cls) => Object.assign(document.createElement(tag), { textContent: text, className: cls || '' });
function show(id, focus) {
  const s = STEPS[id], opts = make('div', '', 'opts');
  const option = (text, to) => {
    const b = make('button', text); b.type = 'button';
    b.addEventListener('click', () => show(to, true)); opts.append(b);
  };
  const head = make('p', s.q || s.a, s.q ? 'q' : 'ans');
  head.tabIndex = -1;
  if (s.q) s.o.forEach(([text, to]) => option(text, to));
  if (id !== 'start') option('Start again', 'start');
  ask.replaceChildren(head, ...(s.t ? [make('p', s.t), make('p', 'This is a guide, not legal advice. We will confirm it with you.')] : []), opts);
  if (focus) head.focus({ preventScroll: true });
}
show('start');

// ---- Checklist: never stored, because the computer may be shared ----
const ticks = [...document.querySelectorAll('#list input')];
const tally = () => {
  const n = ticks.filter((t) => t.checked).length;
  $('#prog').value = n;
  $('#done').textContent = n === ticks.length ? 'All ready. Well done.' : `${n} of ${ticks.length} ready`;
};
$('#list').addEventListener('change', tally); tally();
$('#print').addEventListener('click', () => { document.body.classList.add('only-list'); print(); });
addEventListener('afterprint', () => document.body.classList.remove('only-list'));

// ---- Enquiry: hands a drafted message to the visitor's own email app ----
const enquiryLink = (d) => {
  const body = `Name: ${d.name}\nPhone: ${d.phone}\nHelp needed: ${d.topic}\nBest time to call: ${d.time}\n\nPlease contact me to arrange a first conversation.`;
  return `mailto:info@bbcmsummons.co.za?subject=${encodeURIComponent(`Website enquiry: ${d.topic}`)}&body=${encodeURIComponent(body)}`;
};
$('#enquiry').addEventListener('submit', (e) => {
  e.preventDefault();
  location.href = enquiryLink(Object.fromEntries(new FormData(e.target)));
  $('#sent').textContent = 'Your email app should now be open. If it is not, call 083 762 7112 or write to info@bbcmsummons.co.za.';
});
