/**
 * The divorce papers: seven papers made from one set of details. The wording follows what was filled in: the kind of marriage, the
 * property system, the children, each asset, debt and pension, and whether the divorce is opposed. It never states a fact nobody typed.
 * The law it leans on: Divorce Act 70 of 1979 (sections 2, 4, 6, 7 and 9), Matrimonial Property Act 88 of 1984 (chapter I),
 * Recognition of Customary Marriages Act 120 of 1998, Civil Union Act 17 of 2006, Children's Act 38 of 2005.
 */
export const H = (t) => ({ h: t }), P = (t) => ({ p: t }), C = (t) => ({ c: t }), R = (t) => ({ r: t }), S = (t) => ({ s: t }), B = (t) => `\u0002${t}\u0003`; // B marks bold words
export const UP = (s) => s.toLocaleUpperCase('en-ZA');
export const lines = (s) => s.split('\n').map((x) => x.trim()).filter(Boolean);
export const day = (iso) => (/^\d{4}-\d{2}-\d{2}$/.test(iso) ? new Date(`${iso}T12:00Z`).toLocaleDateString('en-ZA', { timeZone: 'UTC', day: 'numeric', month: 'long', year: 'numeric' }).replace(/^0/, '') : iso);

const REGIMES = ['In community of property', 'Out of community of property, with accrual', 'Out of community of property, without accrual'];
const KINDS = ['Civil marriage', 'Customary marriage', 'Civil union', 'Religious marriage'], OPPOSED = ['Unopposed: the parties have settled', 'Opposed'];
const SEXES = ['Not stated', 'Female', 'Male'], PARTIES = ['Plaintiff', 'Defendant'], SPLIT = 'Sold, and the money shared equally', EVEN = 'Shared equally';
const HOMES = ['The plaintiff', 'The defendant', 'Both, in equal shares'], CHILD_PAY = ['Not claimed', 'Defendant pays', 'Plaintiff pays'], SPOUSE_PAY = ['Not claimed', 'Defendant pays the plaintiff', 'Plaintiff pays the defendant'];
const RISES = ['The change in the consumer price index', '10%', '10%, or the change in the consumer price index if that is more'], COSTS = ['Each party pays their own', 'The defendant pays'];
const ASSETS = ['House or land', 'Vehicle', 'Furniture', 'Bank account', 'Investment or policy', 'Business', 'Other'];
const PAPERS = ['Marriage certificate', 'Antenuptial contract', 'Birth certificate', 'Identity document', 'Title deed', 'Vehicle papers', 'Pension fund statement', 'Bank statement', 'Payslip', 'Proof of address', 'Earlier agreement', 'Court order', 'Other document'];

/** A list is saved as text: [{...}, ...]. Older matters have one item on each line. */
export function rowsOf(key, text = '') {
  if (text.startsWith('[{') || text === '[]') { try { return JSON.parse(text); } catch { return []; } }
  return lines(text).map((l) => {
    if (key === 'children') { const born = l.match(/\d{4}-\d{2}-\d{2}/)?.[0] ?? ''; return { name: l.replace(born, '').replace(/[\s,;]+$/, '').trim(), born }; }
    const kind = PAPERS.find((p) => p.toLowerCase() === l.toLowerCase()); return kind ? { kind } : { kind: 'Other document', about: l };
  });
}
const kids = (d) => rowsOf('children', d.children).map((k) => ({ ...k, name: k.name || '[Name of the child]', age: k.born ? Number(d.today.slice(0, 4)) - Number(k.born.slice(0, 4)) - (d.today.slice(5) < k.born.slice(5) ? 1 : 0) : null }));
const minors = (d) => kids(d).filter((k) => k.age === null || k.age < 18);

const settled = (g) => g.opposed !== OPPOSED[1], any = (g) => rowsOf('children', g.children).length > 0, accrual = (g) => g.regime === REGIMES[1];
/** Section 7(7)(c) of the Divorce Act: no pension share when accrual was excluded in a marriage on or after 1 November 1984. */
const noPension = (g) => g.regime === REGIMES[2] && !(g.married && g.married < '1984-11-01');

/** key: [label, kind, extra]. kind as in documents.mjs, or { list: [[key, label, kind], ...], add }. extra.when: ask only if this is true. */
export const DIVORCE_FIELDS = {
  opposed: ['The divorce is', OPPOSED], court: ['Court', ['High Court', 'Regional Court']], seat: ['Division and place', 'text', { hint: 'For example: Gauteng, Pretoria' }],
  caseNo: ['Case number', 'text', { hint: 'Leave open if there is none yet', optional: true }], days: ['Days to give notice of intention to defend', 'text', { start: 'TEN' }], hearing: ['Court date', 'date', { optional: true, when: settled }],
  pName: ['Plaintiff: full names and surname'], pId: ['Plaintiff: ID number'], pSex: ['Plaintiff is', SEXES], pWork: ['Plaintiff: occupation'], pEmployer: ['Plaintiff: employer and employee number', 'text', { optional: true }], pHome: ['Plaintiff: home address'],
  dName: ['Defendant: full names and surname'], dId: ['Defendant: ID number'], dSex: ['Defendant is', SEXES], dWork: ['Defendant: occupation'], dEmployer: ['Defendant: employer and employee number', 'text', { optional: true }], dHome: ['Defendant: home address'],
  kind: ['Kind of marriage', KINDS], married: ['Date of marriage', 'date'], marriedAt: ['Place of marriage'], regime: ['Marriage system', REGIMES],
  reasons: ['Why the marriage broke down', 'area', { hint: 'One reason on each line', start: 'The parties no longer communicate meaningfully with each other.\nThe parties no longer share a bed or live as husband and wife.\nThe parties have lost all love and affection for each other.' }],
  children: ['Children', { list: [['name', 'Full names and surname'], ['born', 'Date of birth', 'date'], ['id', 'ID number'], ['sex', 'Girl or boy', ['Not stated', 'Girl', 'Boy']], ['school', 'School'], ['amount', 'Maintenance each month (R)']], add: 'Add a child' }, { optional: true }],
  livesWith: ['The children live mainly with', HOMES, { when: any }],
  contact: ['Contact with the other parent', 'area', { when: any, optional: true, hint: 'One term on each line. Change these to what was agreed.', start: 'Every second weekend, from Friday at 17:00 to Sunday at 17:00.\nOne night in the middle of each week, from Wednesday at 15:00 until school on Thursday morning.\nHalf of every school holiday. The parents agree on the halves at least 14 days before, and if they do not agree, the halves alternate.\nPublic holidays alternate between the parents.\nMother\u2019s Day is spent with the mother and Father\u2019s Day with the father.\nThe parent who is not with a child on that child\u2019s birthday has a phone or video call.\nReasonable phone and video contact every day, which neither parent records or disturbs.' }],
  care: ['Other terms on the children', 'area', { optional: true, when: any, hint: 'One term on each line' }],
  childPay: ['Maintenance for the children', CHILD_PAY, { when: any }],
  childCosts: ['The parent who pays maintenance also pays', 'area', { when: (g) => any(g) && g.childPay && g.childPay !== CHILD_PAY[0], optional: true, hint: 'One item on each line', start: 'half of all school fees, uniforms, stationery and other school costs\nthe children\u2019s medical aid, and half of the medical costs it does not cover\nhalf of the sport and other activities the parents agree on in writing' }],
  spousePay: ['Maintenance for a spouse', SPOUSE_PAY], spouseAmount: ['Spouse maintenance each month (R)', 'text', { when: (g) => g.spousePay && g.spousePay !== SPOUSE_PAY[0] }],
  spouseUntil: ['Spouse maintenance ends after', 'text', { optional: true, hint: 'For example: 24 months', when: (g) => g.spousePay && g.spousePay !== SPOUSE_PAY[0] }],
  spouseWhy: ['Why spouse maintenance is needed', 'area', { hint: 'One fact on each line', when: (g) => g.spousePay && g.spousePay !== SPOUSE_PAY[0] }],
  rise: ['Maintenance goes up each year on 1 March by', RISES, { when: (g) => (any(g) && g.childPay && g.childPay !== CHILD_PAY[0]) || (g.spousePay && g.spousePay !== SPOUSE_PAY[0]) }],
  support: ['Other terms on maintenance', 'area', { optional: true, hint: 'One term on each line' }],
  assets: ['Property', { list: [['kind', 'What it is', ASSETS], ['about', 'Description'], ['where', 'Address, or where it is held'], ['number', 'Registration or account number'], ['value', 'Value (R)'], ['to', 'Goes to', [...PARTIES, SPLIT, EVEN]]], add: 'Add property' }, { optional: true }],
  debts: ['Debts', { list: [['owed', 'Owed to'], ['about', 'What for'], ['number', 'Account number'], ['value', 'Amount (R)'], ['to', 'Paid by', [...PARTIES, EVEN]]], add: 'Add a debt' }, { optional: true }],
  pStart: ['Plaintiff: value of estate at the marriage (R)', 'text', { when: accrual, hint: 'Adjusted for inflation to today' }], pNow: ['Plaintiff: value of estate now (R)', 'text', { when: accrual }],
  dStart: ['Defendant: value of estate at the marriage (R)', 'text', { when: accrual, hint: 'Adjusted for inflation to today' }], dNow: ['Defendant: value of estate now (R)', 'text', { when: accrual }],
  dFund: ['Defendant\u2019s pension fund and member number', 'text', { optional: true, hint: 'Only if the plaintiff claims a share' }], dShare: ['Share of it for the plaintiff (%)', 'text', { start: '50', when: (g) => !!g.dFund }],
  pFund: ['Plaintiff\u2019s pension fund and member number', 'text', { optional: true, hint: 'Only if the defendant claims a share' }], pShare: ['Share of it for the defendant (%)', 'text', { start: '50', when: (g) => !!g.pFund }],
  property: ['Other terms on property', 'area', { optional: true, hint: 'One term on each line' }],
  forfeit: ['Forfeiture of benefits: the facts', 'area', { optional: true, hint: 'Only if the plaintiff claims it. One fact on each line.' }],
  costs: ['Costs', COSTS],
  attorney: ['Attorney'], firm: ['Law firm'], firmHome: ['Law firm: address'], firmReach: ['Law firm: phone and email'], place: ['Signed at'],
  annexures: ['Annexures', { list: [['kind', 'Document', PAPERS], ['about', 'Whose, or what it shows'], ['pages', 'Pages'], ['seen', 'Original checked', ['No', 'Yes']]], add: 'Add an annexure' }, { optional: true, start: '[{"kind":"Marriage certificate"}]' }],
};
/** How the form is divided. A detail that is in none of these comes under "Details". */
export const SECTIONS = [
  ['Court and case', ['opposed', 'court', 'seat', 'caseNo', 'days', 'hearing']], ['Plaintiff', ['pName', 'pId', 'pSex', 'pWork', 'pEmployer', 'pHome']], ['Defendant', ['dName', 'dId', 'dSex', 'dWork', 'dEmployer', 'dHome']],
  ['Marriage', ['kind', 'married', 'marriedAt', 'regime', 'reasons']], ['Children', ['children', 'livesWith', 'contact', 'care']], ['Maintenance', ['childPay', 'childCosts', 'spousePay', 'spouseAmount', 'spouseUntil', 'spouseWhy', 'rise', 'support']],
  ['Property and debts', ['assets', 'debts', 'pStart', 'pNow', 'dStart', 'dNow', 'property', 'forfeit', 'costs']], ['Pensions', ['dFund', 'dShare', 'pFund', 'pShare']], ['Annexures', ['annexures']], ['Attorney', ['attorney', 'firm', 'firmHome', 'firmReach', 'place']],
];

// ---- Words and numbers ----
const number = (v) => { const t = String(v ?? '').replace(/[R\s\u00a0]/gi, '').replace(/,(\d{2})$/, '.$1').replace(/,/g, ''); return /^\d+(\.\d+)?$/.test(t) ? Number(t) : null; };
const ONES = ' one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' '), TENS = '  twenty thirty forty fifty sixty seventy eighty ninety'.split(' ');
const words = (n) => (n < 20 ? ONES[n] : n < 100 ? TENS[Math.floor(n / 10)] + (n % 10 ? `-${ONES[n % 10]}` : '')
  : [[1e6, 'million'], [1e3, 'thousand'], [100, 'hundred']].filter(([m]) => n >= m).slice(0, 1).map(([m, w]) => `${words(Math.floor(n / m))} ${w}${n % m ? `${n % m < 100 ? ' and' : ''} ${words(n % m)}` : ''}`)[0]);
/** 1500 → "R 1 500.00". An amount that is not a number is shown as it was typed. */
const rand = (v) => { const n = number(v); return n === null ? String(v || 'R [amount]') : `R\u00a0${n.toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, '\u00a0')}`; };
const inWords = (v) => { const n = number(v), cents = n && Math.round((n % 1) * 100); return n ? `${B(rand(v))} (${words(Math.floor(n))} rand${cents ? ` and ${words(cents)} cents` : ''})` : B(rand(v)); };
const idText = (id) => id.replace(/^(\d{6})\s?(\d{4})\s?(\d{2})\s?(\d)$/, '$1\u00a0$2\u00a0$3\u00a0$4');
const letter = (i) => (i < 26 ? '' : String.fromCharCode(96 + Math.floor(i / 26))) + String.fromCharCode(97 + (i % 26));
const lower = (s) => s.replace(/^(In|Out)/, (w) => w.toLowerCase()), end = (s) => s.replace(/[.;,\s]+$/, '');
const other = (who) => (who === 'plaintiff' ? 'defendant' : 'plaintiff');

/** The last item of a list ends with a full stop. */
const subs = (items) => items.map((t, i) => ({ sub: `(${letter(i)}) ${i === items.length - 1 ? t.replace(/;$/, '.') : t}` }));
/** Numbered points under headings, with lettered points below them. */
function numbered() {
  const out = []; let n = 0;
  return { out, head: (t) => out.push(S(UP(t))), point: (t, below = []) => { n += 1; out.push(P(`${n}. ${t}`), ...subs(below)); } };
}

// ---- Parts the papers share ----
export const heading = (d, title) => {
  const [division, ...rest] = d.seat.split(','), town = rest.join(',').trim();
  return [...(d.court === 'Regional Court' ? [C(`IN THE REGIONAL COURT FOR THE REGIONAL DIVISION OF ${UP(division.trim())}`), ...(town ? [C(`HELD AT ${UP(town)}`)] : [])]
    : [C('IN THE HIGH COURT OF SOUTH AFRICA'), C(`(${UP(division.trim()).replace(/ DIVISION$/, '')} DIVISION${town ? `, ${UP(town)}` : ''})`)]),
  R(`CASE NO: ${d.caseNo || '____________________'}`), P('In the matter between:'),
  { pair: [UP(d.pName), 'Plaintiff'] }, P(`(Identity number: ${idText(d.pId)})`), P('and'), { pair: [UP(d.dName), 'Defendant'] }, P(`(Identity number: ${idText(d.dId)})`), { title }];
};
const LINE = '______________________________', BLANK = 'SIGNED at _________________ on this _____ day of _________________ 20____.';
export const dated = (d) => P(`DATED at ${B(UP(d.place))} on this ______ day of ____________________ 20____.`);
const attorneys = (d) => [LINE, B(UP(d.attorney)), "PLAINTIFF'S ATTORNEYS", B(UP(d.firm)), d.firmHome, d.firmReach];
const lawyers = (d) => [{ two: [attorneys(d), []] }]; // a "two" block stays on one page
const signed = (name, role) => [P(BLANK), { two: [[LINE, B(UP(name)), `(${role})`], [B('AS WITNESSES:'), '1. _______________________', 'Name: ___________________', '2. _______________________', 'Name: ___________________']] }];
const annexed = (d) => rowsOf('annexures', d.annexures).map((a, i) => ({ ...a, mark: UP(letter(i)), title: a.kind === 'Other document' && a.about ? a.about : `${a.kind}${a.about ? `: ${a.about}` : ''}` }));
/** " A copy of ... is annexed, marked Annexure A." or nothing. nth: the second birth certificate goes with the second child. */
const see = (d, kind, what, nth = 0) => { const a = annexed(d).filter((x) => x.kind === kind)[nth]; return a ? ` A copy of the ${what} is annexed, marked ${B(`Annexure \u201c${a.mark}\u201d`)}.` : ''; };
const union = (d) => (d.kind === KINDS[2] ? 'civil union' : 'marriage');
/** "an adult female, identity number ..., a teacher employed by ..., of ..." */
const person = (d, p) => `${B(UP(d[`${p}Name`]))}, an adult${d[`${p}Sex`] === 'Not stated' ? '' : ` ${d[`${p}Sex`].toLowerCase()}`}, identity number ${B(idText(d[`${p}Id`]))}, ${/^unemployed$/i.test(d[`${p}Work`]) ? 'currently unemployed' : `occupation: ${d[`${p}Work`]}${d[`${p}Employer`] ? `, employed by ${d[`${p}Employer`]}` : ''}`}, of ${B(d[`${p}Home`])}`;
const childText = (k) => `${B(k.name)}${k.id ? `, identity number ${idText(k.id)}` : ''}${k.born ? `, born on ${B(day(k.born))}` : ''}`;
const theKids = (all) => (all.length === 1 ? 'minor child' : 'minor children');
const homeOf = (d) => (d.livesWith === HOMES[0] ? 'plaintiff' : d.livesWith === HOMES[1] ? 'defendant' : '');
const childPayer = (d) => (!minors(d).length || d.childPay === CHILD_PAY[0] ? '' : d.childPay === CHILD_PAY[1] ? 'defendant' : 'plaintiff'), spousePayer = (d) => (d.spousePay === SPOUSE_PAY[0] ? '' : d.spousePay === SPOUSE_PAY[1] ? 'defendant' : 'plaintiff');
/** Each pension share that is claimed: whose fund, which fund, how much, for whom. */
const pensions = (d) => (noPension(d) ? [] : [['defendant', d.dFund, d.dShare], ['plaintiff', d.pFund, d.pShare]].filter(([, fund]) => fund).map(([member, fund, share]) => ({ member, fund, share: `${end(share).replace(/\s*%$/, '')}%`, gets: other(member) })));
const isList = (d) => ({ all: minors(d), assets: rowsOf('assets', d.assets), debts: rowsOf('debts', d.debts) });
const asset = (a) => `${B(a.about || a.kind)}${a.where ? `, ${a.kind === 'House or land' ? 'situated at' : 'held at'} ${a.where}` : ''}${a.number ? `, ${a.kind === 'Vehicle' ? 'registration' : a.kind === 'House or land' ? 'title deed or erf' : 'account'} number ${a.number}` : ''}${a.value ? `, value about ${rand(a.value)}` : ''}`;
/** Before the verb: a comma only when details came between. */
const then = (text) => (text.includes(', ') ? `${text},` : text);
const debt = (x) => `${B(x.owed || '[Owed to]')}${x.about ? ` for ${x.about}` : ''}${x.number ? `, account number ${x.number}` : ''}${x.value ? `, about ${rand(x.value)}` : ''}`;

/** What the plaintiff asks the court for. The summons and the particulars use the same list. */
function prayers(d) {
  const { all } = isList(d), home = homeOf(d), where = settled(d) ? ', as set out in the settlement agreement' : ', as set out in the particulars of claim', ask = [`A decree of divorce${d.kind === KINDS[2] ? ', dissolving the civil union between the parties' : ''};`];
  if (all.length) {
    ask.push(home ? `That the ${theKids(all)} live mainly with the ${home}, and that the ${other(home)} has contact${where};` : `That the ${theKids(all)} live with both parties in equal shares${where};`);
    ask.push(`That both parties keep full parental responsibilities and rights in terms of the Children\u2019s Act 38 of 2005;`);
  }
  if (childPayer(d)) ask.push(`That the ${childPayer(d)} pays maintenance for the ${theKids(all)}${where};`);
  if (spousePayer(d)) ask.push(`That the ${spousePayer(d)} pays maintenance to the ${other(spousePayer(d))}${where};`);
  if (d.support) ask.push(`An order on the other terms of maintenance${where};`);
  if (d.regime === REGIMES[0]) ask.push(`Division of the joint estate${settled(d) ? where : ''};`);
  if (d.regime === REGIMES[1]) ask.push(settled(d) ? `Payment of the accrual claim${where};` : 'That the accrual of each estate be determined, and that the amount found to be due be paid, in terms of chapter I of the Matrimonial Property Act 88 of 1984;');
  for (const p of pensions(d)) ask.push(`That the ${p.gets} be assigned ${B(p.share)} of the ${p.member}\u2019s pension interest, on the date of divorce, in ${B(p.fund)}, in terms of section 7(7)(a) of the Divorce Act 70 of 1979, and that the fund endorse its records and pay that part to the ${p.gets} in terms of section 7(8)(a);`);
  if (d.forfeit) ask.push('That the defendant forfeits the patrimonial benefits of the marriage, wholly or in part, in terms of section 9(1) of the Divorce Act 70 of 1979;');
  if (settled(d)) ask.push('That the settlement agreement between the parties be made an order of court in terms of section 7(1) of the Divorce Act 70 of 1979;');
  ask.push(d.costs === COSTS[1] ? 'Costs of suit;' : settled(d) ? 'That each party pays their own costs;' : 'Costs of suit, if the action is defended;', 'Further and/or alternative relief.');
  return ask.map((t, i) => ({ sub: `(${letter(i)}) ${t}` }));
}
const annexureNote = (d) => (annexed(d).length ? [P(`${B('TAKE NOTICE FURTHER')} that these documents are annexed and form part of the plaintiff\u2019s case:`), ...annexed(d).map((a) => ({ sub: `${B(`Annexure \u201c${a.mark}\u201d`)}: ${a.title}` }))] : []);

const COURT = ['opposed', 'court', 'seat', 'caseNo'], WHO = ['pName', 'pId', 'dName', 'dId'], FIRM = ['attorney', 'firm', 'firmHome', 'firmReach', 'place'];
const PEOPLE = ['pName', 'pId', 'pSex', 'pWork', 'pEmployer', 'pHome', 'dName', 'dId', 'dSex', 'dWork', 'dEmployer', 'dHome'];
const CLAIM = ['kind', 'married', 'marriedAt', 'regime', 'children', 'livesWith', 'childPay', 'spousePay', 'support', 'dFund', 'dShare', 'pFund', 'pShare', 'costs'];
const paper = (id, title, fields, build) => ({ id, title, group: 'Court papers', draft: true, court: true, fields, build });

export const DIVORCE_PAPERS = [
  paper('summons', 'Combined summons: divorce', [...COURT, ...PEOPLE, 'days', ...CLAIM, 'forfeit', 'annexures', ...FIRM], (d) => [...heading(d, 'COMBINED SUMMONS'),
    ...(d.court === 'Regional Court' ? [P('NOTE: this wording follows the High Court form. The Regional Court has its own form of summons. Check it before use, then delete this line.')] : []),
    P(`${B('To the sheriff or his or her deputy:')}`), P(`${B('SERVE')} this summons, with the particulars of claim and all annexures, on the defendant at:`), { sub: B(UP(d.dName)) }, { sub: B(d.dHome) },
    P(`${B('INFORM')} ${person(d, 'd')} (hereinafter called the defendant), that ${person(d, 'p')} (hereinafter called the plaintiff) hereby institutes action against the defendant, in which action the plaintiff claims the relief and on the grounds set out in the particulars annexed hereto.`),
    P(`${B('INFORM')} the defendant further that if the defendant disputes the claim and wishes to defend the action, the defendant shall:`),
    { sub: `(a) within ${B(`${UP(d.days)} DAYS`)} of the service upon the defendant of this summons, file with the registrar of this court notice of intention to defend and serve a copy thereof on the plaintiff's attorneys, which notice shall give an address (not being a post office box or poste restante) for the service upon the defendant of all notices and documents in the action;` },
    { sub: `(b) thereafter, and within ${B('TWENTY DAYS')} after filing and serving notice of intention to defend as aforesaid, file with the registrar and serve upon the plaintiff a plea, exception, or notice to strike out, with or without a counterclaim.` },
    P(`${B('INFORM')} the defendant further that if the defendant fails to file and serve notice as aforesaid, judgment as claimed may be given against the defendant without further notice, or if, having filed and served such notice, the defendant fails to plead, except, make application to strike out or counterclaim, judgment may be given against the defendant.`),
    P(`${B('INFORM')} the defendant further that a person who cannot afford an attorney may ask Legal Aid South Africa for help.`),
    P(settled(d) ? `${B('TAKE NOTICE FURTHER')} that the parties have settled. The plaintiff will ask for a divorce on the ${B('unopposed roll')}, and that the annexed settlement agreement be made an order of court in terms of section 7(1) of the Divorce Act 70 of 1979.` : `${B('TAKE NOTICE FURTHER')} that if the defendant defends the action, the plaintiff will ask for the matter to be placed on the ${B('opposed roll')}.`),
    ...annexureNote(d), S('THE PLAINTIFF CLAIMS:'), ...prayers(d),
    P(`${B('AND')} immediately thereafter serve on the defendant a copy of this summons and return the same to the registrar with whatsoever you have done thereupon.`),
    dated(d), { two: [attorneys(d), [LINE, B('REGISTRAR OF THE COURT'), 'Date: ____________________']] }]),

  paper('particulars', 'Particulars of claim: divorce', [...COURT, ...PEOPLE, ...CLAIM, 'reasons', 'contact', 'care', 'childCosts', 'spouseAmount', 'spouseUntil', 'spouseWhy', 'rise', 'assets', 'debts', 'property', 'forfeit', 'annexures', ...FIRM], (d) => {
    const { out, head, point } = numbered(), { all, assets, debts } = isList(d), home = homeOf(d), agreed = settled(d), pays = childPayer(d), gets = spousePayer(d), them = theKids(all), high = d.court !== 'Regional Court';
    head('The parties');
    point(`The plaintiff is ${person(d, 'p')}.`); point(`The defendant is ${person(d, 'd')}.`);
    head('Jurisdiction');
    point(`This court has jurisdiction in terms of section 2(1) of the Divorce Act 70 of 1979${high ? '' : ', read with section 29(1B) of the Magistrates\u2019 Courts Act 32 of 1944'}, in that the plaintiff and/or the defendant is domiciled in the area of jurisdiction of this court on the date on which this action is instituted, alternatively is ordinarily resident in that area on that date and has been ordinarily resident in the Republic for not less than one year immediately before it.`);
    head(d.kind === KINDS[2] ? 'The civil union' : 'The marriage');
    const when = `on ${B(day(d.married))} at ${B(d.marriedAt)}`, cert = see(d, 'Marriage certificate', 'marriage certificate');
    if (d.kind === KINDS[1]) {
      point(`The parties concluded a customary marriage with each other ${when}, as contemplated in the Recognition of Customary Marriages Act 120 of 1998. The marriage still subsists.${cert}`);
      point('The requirements of section 3(1) of that Act were met, in that:', ['both parties were older than 18 years;', 'both parties consented to be married to each other under customary law; and', 'the marriage was negotiated and entered into or celebrated in accordance with customary law.']);
      point('A customary marriage that is not registered is still valid, in terms of section 4(9) of that Act. This court may dissolve the marriage by a decree of divorce in terms of section 8.');
    } else if (d.kind === KINDS[2]) {
      point(`The parties entered into a civil union with each other ${when}, in terms of the Civil Union Act 17 of 2006. The civil union still subsists.${cert}`);
      point('In terms of section 13 of that Act the legal consequences of a marriage apply to a civil union, and the Divorce Act 70 of 1979 therefore applies.');
    } else if (d.kind === KINDS[3]) point(`The parties were married to each other by religious rites ${when}. The marriage still subsists.${cert} [State the religion, and on what basis this court may grant a decree of divorce]`);
    else point(`The parties were married to each other ${when}. The marriage still subsists.${cert}`);
    const anc = see(d, 'Antenuptial contract', 'antenuptial contract');
    if (d.regime === REGIMES[0]) point(`The parties are married ${B('in community of property')} and of profit and loss. There is one joint estate, which falls to be divided on divorce.`);
    if (d.regime === REGIMES[1]) { point(`The parties are married ${B('out of community of property, with the accrual system')}, in terms of an antenuptial contract.${anc}`);
      point('In terms of section 3 of the Matrimonial Property Act 88 of 1984, the spouse whose estate shows no accrual or a smaller accrual has a claim against the other for half of the difference between the accruals of the two estates.'); }
    if (d.regime === REGIMES[2]) point(`The parties are married ${B('out of community of property, without the accrual system')}, in terms of an antenuptial contract.${anc} Each party keeps their own estate.`);
    head('The children');
    if (!all.length) point('There are no minor children of the marriage.');
    else {
      point(`${all.length === 1 ? 'One minor child was' : `${words(all.length).replace(/^./, UP)} minor children were`} born of the marriage:`, all.map((k, i) => `${childText(k)}${k.age === null ? '' : `, now ${k.age} ${k.age === 1 ? 'year' : 'years'} old`}${k.sex && k.sex !== 'Not stated' ? `, a ${k.sex.toLowerCase()}` : ''}${k.school ? `, at school at ${k.school}` : ''}.${see(d, 'Birth certificate', 'birth certificate', i)}`));
      point(home ? `It is in the best interests of the ${them}, as contemplated in section 7 of the Children\u2019s Act 38 of 2005, to live mainly with the ${B(home)}, and that the ${B(other(home))} has contact as follows:` : `It is in the best interests of the ${them}, as contemplated in section 7 of the Children\u2019s Act 38 of 2005, to live with both parties in equal shares, as follows:`, [...lines(d.contact), ...lines(d.care)].length ? [...lines(d.contact), ...lines(d.care)] : ['[Contact with the children]']);
      point(`Both parties keep full parental responsibilities and rights in terms of section 18 of the Children\u2019s Act, and must consult each other on major decisions, including:`, ['school and education;', 'medical treatment;', 'religion and culture;', 'a move to another home that affects contact; and', 'leaving the Republic.']);
      if (pays) point(`Both parents must support the ${them} according to their means. The plaintiff claims that the ${B(pays)} pays:`, [...all.map((k) => `for ${B(k.name)}, ${inWords(k.amount)} each month;`), ...lines(d.childCosts).map((t) => `${end(t)};`), `a yearly increase on 1 March, by ${d.rise[0].toLowerCase()}${end(d.rise.slice(1))}.`]);
    }
    if (d.support) point('On maintenance the plaintiff further claims:', lines(d.support));
    if (assets.length) { head('The property of the parties'); point('The parties have the following property:', assets.map((a) => { const same = assets.filter((x) => x.kind === a.kind).indexOf(a); return `${asset(a)}.${a.kind === 'House or land' ? see(d, 'Title deed', 'title deed', same) : a.kind === 'Vehicle' ? see(d, 'Vehicle papers', 'registration papers', same) : ''}`; })); }
    if (d.property) { if (!assets.length) head('The property of the parties'); point('On property the plaintiff further states:', lines(d.property)); }
    if (debts.length) { head('The debts of the parties'); point('The parties have the following debts:', debts.map((x) => `${debt(x)}.`)); point(`The debts must be divided ${agreed ? 'as set out in the settlement agreement' : 'between the parties as the court finds just'}.`); }
    if (pensions(d).length) { head('Pension interest'); pensions(d).forEach((p, i) => { point(`The ${p.member} is a member of ${B(p.fund)}. In terms of section 7(7)(a) of the Divorce Act the ${p.member}\u2019s pension interest is deemed to be part of the ${p.member}\u2019s assets.${see(d, 'Pension fund statement', 'fund statement', i)}`); point(`The ${p.gets} is entitled to ${B(p.share)} of that pension interest, calculated on the date of divorce, and to an order in terms of section 7(8)(a) that the fund endorses its records and pays that part to the ${p.gets}.`); }); }
    head('Why the marriage has broken down');
    point(`The ${union(d)} has broken down irretrievably, as contemplated in section ${d.kind === KINDS[1] ? '8 of the Recognition of Customary Marriages Act' : '4 of the Divorce Act'}, and there is no reasonable prospect of the restoration of a normal marriage relationship between the parties. The reasons include the following:`, lines(d.reasons));
    if (gets) { head('Maintenance for a spouse'); point(`The ${B(other(gets))} needs maintenance from the ${B(gets)}, having regard to the factors in section 7(2) of the Divorce Act, for these reasons:`, lines(d.spouseWhy)); point(`A fair amount is ${inWords(d.spouseAmount)} each month${d.spouseUntil ? `, for ${end(d.spouseUntil)}` : ''}, with a yearly increase on 1 March, by ${d.rise[0].toLowerCase()}${end(d.rise.slice(1))}.`); }
    if (d.forfeit) { head('Forfeiture of benefits'); point('If an order for forfeiture is not made, the defendant will be unduly benefited in relation to the plaintiff, as contemplated in section 9(1) of the Divorce Act, having regard to the duration of the marriage, the circumstances of the breakdown and any substantial misconduct. The plaintiff relies on these facts:', lines(d.forfeit)); }
    if (agreed) { head('The settlement agreement'); point('The parties have signed a written settlement agreement, which is annexed. The plaintiff asks that it be made an order of court in terms of section 7(1) of the Divorce Act.'); }
    const registrar = high ? 'THE REGISTRAR OF THE HIGH COURT' : 'THE REGISTRAR OF THE REGIONAL COURT';
    return [...heading(d, "PLAINTIFF'S PARTICULARS OF CLAIM"), ...out, P(`${B('WHEREFORE')} the plaintiff prays for judgment against the defendant for:`), ...prayers(d), dated(d), ...lawyers(d), P(`${B('TO:')} ${registrar}`), P(`${B('AND TO:')} ${B(UP(d.dName))}, the defendant, ${d.dHome}`)];
  }),

  paper('settlement', 'Settlement agreement: divorce', [...COURT, ...PEOPLE.filter((k) => /Name|Id|Home/.test(k)), ...CLAIM, 'contact', 'care', 'childCosts', 'spouseAmount', 'spouseUntil', 'rise', 'assets', 'debts', 'pStart', 'pNow', 'dStart', 'dNow', 'property', 'annexures', 'attorney', 'firm'], (d) => {
    const { all, assets, debts } = isList(d), out = [], home = homeOf(d), pays = childPayer(d), spouse = spousePayer(d), them = theKids(all); let n = 0;
    const part = (title, points) => { n += 1; out.push(S(`${n}. ${UP(title)}`), ...points.flatMap((x, i) => { const [t, below = []] = [x].flat(1); return [P(`${n}.${i + 1} ${t}`), ...subs(below)]; })); };
    const rise = `The amount goes up each year on 1 March by ${d.rise[0].toLowerCase()}${end(d.rise.slice(1))}. The index is the one Statistics South Africa published for the 12 months before.`.replace(/ The index.*/, (t) => (/index/.test(d.rise) ? t : ''));
    const how = (to) => `It is paid in advance, on or before the first day of each month, into the bank account the ${to} names in writing. The first payment is due on the first day of the month after the divorce.`;
    part('The divorce', [`The parties ask that a decree of divorce be granted, dissolving the ${union(d)} between them.`, 'If the court grants a decree of divorce, the parties ask that this agreement be made an order of court.']);
    if (all.length) {
      part('The children', [[`The ${them} of the marriage ${all.length === 1 ? 'is' : 'are'}:`, all.map((k) => `${childText(k)}${k.school ? `, at school at ${k.school}` : ''};`)],
        home ? `The ${them} live mainly with the ${B(home)}.` : `The ${them} live with both parties in equal shares.`,
        [home ? `The ${B(other(home))} has contact with the ${them} as follows:` : 'The time with each parent is divided as follows:', lines(d.contact).length ? lines(d.contact) : ['[Contact with the children]']],
        ['The parties remain co-holders of full parental responsibilities and rights as set out in section 18 of the Children\u2019s Act 38 of 2005. Each parent:', ['consults the other on major decisions about school, health, religion and where the children live;', 'keeps the other informed of the children\u2019s health, schooling and wellbeing;', 'does not speak badly of the other in front of the children, or let others do so; and', 'does not take the children out of the Republic without the written consent of the other or an order of court.']], ...lines(d.care)]);
    }
    if (pays) part('Maintenance for the children', [[`The ${B(pays)} pays maintenance to the ${B(other(pays))}:`, all.map((k) => `for ${B(k.name)}, ${inWords(k.amount)} each month;`)], how(other(pays)), rise, ...(lines(d.childCosts).length ? [[`The ${pays} also pays:`, lines(d.childCosts).map((t) => `${end(t)};`)]] : []),
      ['Maintenance for a child ends when the child becomes self-supporting, dies, or is adopted by another person. It does not end only because the child turns 18.']]);
    if (spouse) part('Maintenance for a spouse', [`The ${B(spouse)} pays maintenance to the ${B(other(spouse))} of ${inWords(d.spouseAmount)} each month. ${how(other(spouse))}`, rise, ['It ends on the first of these:', [`the death of the ${other(spouse)};`, `the ${other(spouse)} marries again or enters into a civil union;`, ...(d.spouseUntil ? [`${end(d.spouseUntil)} have passed after the divorce.`] : ['a court orders that it ends.'])]]]);
    else part('No maintenance between the parties', ['Neither party claims maintenance for themselves from the other, now or in future.']);
    if (d.support) part('Other terms on maintenance', lines(d.support));

    if (d.regime === REGIMES[0]) part('The joint estate', ['The parties are married in community of property. They divide the joint estate as set out in this agreement.', 'Except where this agreement says otherwise, each party keeps, as their own property, what is now in their possession or registered in their name.']);
    if (d.regime === REGIMES[1]) {
      const [ps, pn, ds, dn] = ['pStart', 'pNow', 'dStart', 'dNow'].map((k) => number(d[k])), known = [ps, pn, ds, dn].every((x) => x !== null), pa = Math.max(0, pn - ps), da = Math.max(0, dn - ds), claim = Math.abs(pa - da) / 2, owes = pa > da ? 'plaintiff' : 'defendant';
      const row = (p, start, now, grew) => [`the ${p}\u2019s estate was worth ${rand(start)} at the marriage, adjusted for inflation;`, `the ${p}\u2019s estate is now worth ${rand(now)};`, `the accrual of the ${p}\u2019s estate is ${known ? rand(grew) : 'R [amount]'};`];
      part('The accrual', ['The parties are married out of community of property, with the accrual system in terms of chapter I of the Matrimonial Property Act 88 of 1984.', ['The parties agree that:', [...row('plaintiff', d.pStart, d.pNow, pa), ...row('defendant', d.dStart, d.dNow, da), known ? `the difference between the accruals is ${rand(Math.abs(pa - da))}, and half of it is ${B(rand(claim))}.` : 'half of the difference between the accruals is R [amount].']],
        !known ? 'The [plaintiff or defendant] pays that amount to the other within 90 days after the divorce.' : claim ? `The ${B(owes)} pays ${inWords(claim.toFixed(2))} to the ${B(other(owes))} within 90 days after the divorce.` : 'Neither party owes the other an accrual claim.']);
    }
    if (d.regime === REGIMES[2]) part('Separate estates', ['The parties are married out of community of property, without the accrual system. Each party keeps their own estate, except where this agreement says otherwise.']);
    const goes = (a, days, papers) => { const to = a.to === 'Defendant' ? 'defendant' : 'plaintiff'; return [`${then(asset(a))} becomes the sole property of the ${B(to)}, on these terms:`, papers(to, other(to), days)]; };
    const clause = (a) => {
      if (a.to === EVEN) return `${then(asset(a))} is shared equally between the parties.`;
      if (a.to === SPLIT) return [`${then(asset(a))} is sold, on these terms:`, ['it is put on the market within 30 days after the divorce, and sold at the best price that can reasonably be had;', 'the parties together choose the agent or dealer;', 'the bond or finance, commission and costs of the sale are paid first, and the parties share the rest equally;', 'until it is sold, the parties pay the bond or finance, rates, levies and insurance in equal shares; and', 'if the parties cannot agree on any of this, either of them may ask the court to decide.']];
      if (a.kind === 'House or land') return goes(a, 30, (to, from) => [`the ${from} signs everything needed for the transfer within 30 days after being asked in writing;`, `the ${to} pays the costs of the transfer; and`, `the ${to} takes over any bond, and has the ${from} released from it within 60 days after the divorce.`]);
      if (a.kind === 'Vehicle') return goes(a, 14, (to, from) => [`the ${from} signs everything needed for the change of ownership within 14 days after being asked in writing; and`, `the ${to} takes over any finance agreement and protects the ${from} against claims under it.`]);
      return `${then(asset(a))} becomes the sole property of the ${B(a.to === 'Defendant' ? 'defendant' : 'plaintiff')}.`;
    };
    for (const [title, want] of [['House and land', ['House or land']], ['Vehicles', ['Vehicle']], ['Furniture and household goods', ['Furniture']], ['Other property', ASSETS.slice(3)]]) { const some = assets.filter((a) => want.includes(a.kind ?? 'Other')); if (some.length) part(title, some.map(clause)); }
    if (d.property) part('Other terms on property', lines(d.property));
    if (pensions(d).length) part('Pension interest', pensions(d).flatMap((p) => [`The ${p.member} is a member of ${B(p.fund)}. The ${B(p.gets)} is entitled to ${B(p.share)} of the ${p.member}\u2019s pension interest in that fund, calculated on the date of divorce, in terms of section 7(7)(a) of the Divorce Act 70 of 1979.`,
      `The parties ask the court to order, in terms of section 7(8)(a) of that Act read with section 37D(1)(d) of the Pension Funds Act 24 of 1956 where it applies, that the fund endorses its records and pays that part to the ${p.gets}, or transfers it to an approved fund the ${p.gets} chooses in writing.`]));
    if (debts.length) part('Debts', [...debts.map((x) => (x.to === EVEN ? `${then(debt(x))} is paid by the parties in equal shares.` : `${then(debt(x))} is paid by the ${B(x.to === 'Defendant' ? 'defendant' : 'plaintiff')}, who protects the other party against claims for it.`)), 'Each party pays any other debt that he or she made in his or her own name.']);
    part('Protection against claims', ['A party who does not do what this agreement requires makes good any loss this causes the other party.']);
    part('Costs', [d.costs === COSTS[1] ? 'The defendant pays the plaintiff\u2019s costs of the divorce, as agreed or taxed.' : 'Each party pays their own costs of the divorce and of this agreement.']);
    part('Addresses for notices', [['The parties choose these addresses (domicilium citandi et executandi) for all notices and court papers under this agreement:', [`the plaintiff: ${d.pHome};`, `the defendant: ${d.dHome}.`]], 'A notice must be in writing. A party may change their address by written notice to the other.']);
    part('General', ['This agreement is in full and final settlement of all claims between the parties arising from the marriage, and is the whole agreement between them.', 'No change to this agreement is valid unless it is in writing and signed by both parties, and, where it was made an order of court, varied by the court where the law requires it.', 'If a party gives the other more time or does not insist on a right, that right is not given up.', ['Each party confirms that he or she:', ['has read and understands this agreement;', 'had the opportunity to obtain independent legal advice; and', 'signs freely and voluntarily.']]]);
    return [...heading(d, 'SETTLEMENT AGREEMENT'), P(B('in terms of section 7(1) of the Divorce Act 70 of 1979')), S('BACKGROUND'),
      P(`${B('A.')} The parties ${d.kind === KINDS[2] ? 'entered into a civil union' : `were married to each other${d.kind === KINDS[1] ? ' under customary law' : ''}`} on ${B(day(d.married))} at ${B(d.marriedAt)}, ${lower(d.regime)}.`), P(`${B('B.')} ${all.length ? `${words(all.length).replace(/^./, UP)} minor ${all.length === 1 ? 'child was' : 'children were'} born of the marriage.` : 'There are no minor children of the marriage.'}`),
      P(`${B('C.')} The ${union(d)} has broken down irretrievably, and the parties wish to settle everything that follows from its end.`), P(B('THE PARTIES THEREFORE AGREE:')), ...out,
      S('SIGNATURES'), ...signed(d.pName, 'Plaintiff'), ...signed(d.dName, 'Defendant'), S('CERTIFICATE BY THE PLAINTIFF\u2019S ATTORNEY'),
      P(`I, ${B(d.attorney)}, attorney for the plaintiff, certify that I explained this agreement and its consequences to the plaintiff, who told me that he or she understands and accepts it.`), { two: [[LINE, B(UP(d.attorney)), d.firm, 'Date: ____________________'], []] }];
  }),

  paper('no-objection', 'Notice of no objection', [...COURT, ...WHO, 'dHome'], (d) => [...heading(d, 'NOTICE OF NO OBJECTION'), P(`${B('TO:')} THE REGISTRAR OF THE COURT`), P(`${B('AND TO:')} THE PLAINTIFF\u2019S ATTORNEYS`),
    P(`${B('TAKE NOTICE')} that I, ${B(UP(d.dName))}, identity number ${B(idText(d.dId))}, of ${B(d.dHome)}, the defendant, confirm the following:`),
    ...['The combined summons, the particulars of claim and the settlement agreement were served on me.', 'I have read them and I understand them.', `I ${B('do not object')} to a decree of divorce as asked for in the particulars of claim.`, `I signed the settlement agreement freely and voluntarily, and I ${B('consent')} to it being made an order of court in terms of section 7(1) of the Divorce Act 70 of 1979.`, `I do not intend to defend the action or to file a plea, and I agree that the matter may be heard on the ${B('unopposed roll')}.`, 'I had the opportunity to obtain independent legal advice before I signed this notice.'].map((t, i) => P(`${i + 1}. ${t}`)), ...signed(d.dName, 'Defendant')]),

  paper('set-down', 'Notice of set down', [...COURT, ...WHO, 'pHome', 'dHome', 'hearing', ...CLAIM, 'forfeit', 'annexures', ...FIRM], (d) => [...heading(d, 'NOTICE OF SET DOWN'), P(`${B('TO:')} THE REGISTRAR OF THE COURT`), P(`${B('AND TO:')} ${B(UP(d.dName))}, the defendant`),
    P(`${B('TAKE NOTICE')} that the plaintiff ${d.hearing ? `sets this matter down for hearing on the ${B('unopposed roll')} on ${B(day(d.hearing))}, or as soon thereafter as the matter may be heard.` : `asks that this matter be set down for hearing on the ${B('unopposed roll')} on a date the registrar allocates: ____________________ 20____.`}`),
    P(`${B('TAKE NOTICE FURTHER')} that these documents are filed:`), ...['Combined summons;', 'Particulars of claim;', 'Settlement agreement;', 'Notice of no objection by the defendant;', 'Return of service by the sheriff;', `${annexed(d).length ? `Annexures ${annexed(d).map((a) => a.mark).join(', ')}` : 'Annexures'}.`].map((t, i) => ({ sub: `${i + 1}. ${t}` })),
    P(`${B('TAKE NOTICE FURTHER')} that the parties are:`), { rows: [['Plaintiff', `${UP(d.pName)}, identity number ${idText(d.pId)}, of ${d.pHome}`], ['Defendant', `${UP(d.dName)}, identity number ${idText(d.dId)}, of ${d.dHome}`]] },
    P(`${B('TAKE NOTICE FURTHER')} that the defendant does not oppose the divorce, and that the plaintiff will ask for:`), ...prayers(d), dated(d), ...lawyers(d)]),

  paper('index', 'Index', [...COURT, ...WHO, 'annexures', ...FIRM], (d) => { const list = ['Combined summons', "Plaintiff's particulars of claim", ...(settled(d) ? ['Settlement agreement', 'Notice of no objection', 'Notice of set down'] : [])];
    return [...heading(d, 'INDEX'), { table: [['Item', 'Document', 'Pages'], ...list.map((t, i) => [String(i + 1), t, '']), ...annexed(d).map((a, i) => [String(list.length + i + 1), `Annexure ${a.mark}: ${a.title}`, a.pages ?? ''])] }, dated(d), ...lawyers(d)]; }),

  paper('annexure-list', 'Schedule of annexures', [...COURT, ...WHO, 'annexures', ...FIRM], (d) => [...heading(d, 'SCHEDULE OF ANNEXURES'), P('These documents are annexed and form part of the plaintiff\u2019s case.'),
    ...(annexed(d).length ? [{ table: [['Mark', 'Document', 'Checked'], ...annexed(d).map((a) => [a.mark, `${a.title}${a.pages ? ` (pages: ${a.pages})` : ''}`, a.seen === 'Yes' ? 'Yes' : 'No'])] }] : [P('No annexures.')]), P(`${B('Checked')} means that the copy was compared with the original. The originals may be inspected at the offices of the plaintiff\u2019s attorneys.`), dated(d), ...lawyers(d)]),
];

/** The papers of one divorce, in the order they are filed. An opposed divorce has no settlement, no-objection or unopposed set down. */
export const divorceSet = (given) => ['index', 'summons', 'particulars', ...(settled(given) ? ['settlement', 'no-objection', 'set-down'] : []), 'annexure-list'];

/** What does not fit together in the details. Each is a short sentence for the person filling them in. */
export function checks(g, today) {
  const d = { ...g, today }, out = [], all = rowsOf('children', d.children ), papers = rowsOf('annexures', d.annexures), has = (kind) => papers.filter((p) => p.kind === kind).length, family = kids(d);
  const say = (yes, text) => { if (yes) out.push(text); };
  for (const [k, who] of [['pId', 'plaintiff'], ['dId', 'defendant']]) say(d[k] && !/^\d{13}$/.test(d[k].replace(/\s/g, '')), `The ${who}\u2019s ID number does not have 13 digits.`);
  say(!has('Marriage certificate'), 'Add the marriage certificate to the annexures.');
  say(d.regime && d.regime !== REGIMES[0] && !has('Antenuptial contract'), 'Add the antenuptial contract to the annexures.');
  say(all.length > has('Birth certificate'), 'Add a birth certificate for each child to the annexures.');
  for (const k of family.filter((x) => x.age !== null && x.age >= 18)) out.push(`${k.name} is 18 or older, so the papers leave ${k.name} out. An adult child claims maintenance in their own name.`);
  say(family.some((k) => k.age === null || k.age < 18) && d.childPay === CHILD_PAY[0], 'There are children, but no maintenance for them.');
  say(all.length && d.livesWith === HOMES[2] && d.contact === DIVORCE_FIELDS.contact[2].start, 'The children live with both parents. Change the contact terms to the times agreed.');
  say((d.dFund || d.pFund) && noPension(d), 'The pension share is left out: the law does not allow it for a marriage from 1 November 1984 without accrual (section 7(7)(c) of the Divorce Act).');
  for (const k of ['dShare', 'pShare']) say(d[k === 'dShare' ? 'dFund' : 'pFund'] && !(number(String(d[k]).replace('%', '')) > 0 && number(String(d[k]).replace('%', '')) <= 100), 'A pension share must be between 1 and 100.');
  say(rowsOf('assets', d.assets).some((a) => a.kind === 'House or land') && !has('Title deed'), 'Add the title deed to the annexures.');
  say(d.kind === KINDS[3], 'Religious marriage: an attorney must add on what basis the court may grant the divorce.');
  say(d.forfeit && d.opposed !== OPPOSED[1], 'Forfeiture is claimed, but the divorce is marked as settled.');
  return out;
}
