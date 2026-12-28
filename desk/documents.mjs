/**
 * The BBM Legal document generator. Details are filled in once and used in every document that needs them.
 * Each document is a list of blocks: the page shows them, and the Word file is made from the same blocks, so both always match.
 * `auto: true` marks blank forms and general information that anyone may have. Everything with `draft` needs an attorney's check first.
 */

const H = (t) => ({ h: t }), P = (t) => ({ p: t }), C = (t) => ({ c: t }), R = (t) => ({ r: t }), L = (...items) => items.map((t) => ({ li: t })), F = (...labels) => ({ rows: labels.map((l) => [l, '']) });
const NOTE = P('This is general information, not legal advice. Asking for it does not make you a client of BBM Legal.');
const REGIMES = ['In community of property', 'Out of community of property, with accrual', 'Out of community of property, without accrual'];

/** key: [label, kind, extra]. kind: text (left out), date, area, or a list of choices. extra: { hint, start } */
export const FIELDS = {
  court: ['Court', ['High Court', 'Regional Court']],
  seat: ['Division and place', 'text', { hint: 'For example: Gauteng, Pretoria' }],
  caseNo: ['Case number', 'text', { hint: 'Leave open if there is none yet', optional: true }],
  pName: ['Plaintiff: full names and surname'], pId: ['Plaintiff: ID number'], pWork: ['Plaintiff: occupation'], pHome: ['Plaintiff: home address'],
  dName: ['Defendant: full names and surname'], dId: ['Defendant: ID number'], dWork: ['Defendant: occupation'], dHome: ['Defendant: home address'],
  married: ['Date of marriage', 'date'], marriedAt: ['Place of marriage'], regime: ['Marriage system', REGIMES],
  children: ['Children', 'area', { hint: 'One on each line: name, date of birth. For example: Lerato Nkosi, 2017-03-20', optional: true }],
  reasons: ['Why the marriage broke down', 'area', { hint: 'One reason on each line', start: 'The parties no longer communicate meaningfully with each other.\nThe parties no longer share a bed or live as husband and wife.\nThe parties have lost all love and affection for each other.' }],
  care: ['Care of and contact with the children', 'area', { optional: true }],
  support: ['Maintenance', 'area', { optional: true }],
  property: ['Property, pensions and debts', 'area', { optional: true }],
  attorney: ['Attorney'], firm: ['Law firm'], firmHome: ['Law firm: address'], firmReach: ['Law firm: phone and email'],
  days: ['Days to give notice of intention to defend', 'text', { start: 'TEN' }],
  place: ['Signed at'],
  annexures: ['Annexures', 'area', { hint: 'One on each line, in order. For example: Marriage certificate', start: 'Marriage certificate' }],
  deponent: ['Person making the affidavit'], deponentId: ['Their ID number'], deponentHome: ['Their address'], facts: ['The facts', 'area', { hint: 'One fact on each line. They are numbered for you.' }],
  partyA: ['First party'], partyB: ['Second party'], attorneyA: ["First party's attorney", 'text', { optional: true }], attorneyB: ["Second party's attorney", 'text', { optional: true }],
  mediator: ['Mediator'], dispute: ['What is in dispute', 'area'], when: ['Date and time'], how: ['Meeting by', ['Video', 'Phone']], fees: ['Fees and who pays them', 'area'],
  agreed: ['What was agreed', 'area', { hint: 'One point on each line' }], open: ['What is still open', 'area', { hint: 'One point on each line', optional: true }],
  to: ['To'], toHome: ['Their address or email', 'text', { optional: true }], subject: ['Subject'], message: ['Message', 'area'], signed: ['Signed by'],
  claim: ['What is claimed, and why', 'area'], amount: ['Amount claimed (R)'], payBy: ['Pay or reply by', 'date'],
  matter: ['Matter', 'area'],
};

const UP = (s) => s.toLocaleUpperCase('en-ZA');
const lines = (s) => s.split('\n').map((x) => x.trim()).filter(Boolean);
const day = (iso) => (/^\d{4}-\d{2}-\d{2}$/.test(iso) ? new Date(`${iso}T12:00Z`).toLocaleDateString('en-ZA', { timeZone: 'UTC', day: 'numeric', month: 'long', year: 'numeric' }).replace(/^0/, '') : iso);
/** "Lerato Nkosi, 2017-03-20" → { name, born, age } */
export const kids = (s, today) => lines(s).map((l) => {
  const born = l.match(/\d{4}-\d{2}-\d{2}/)?.[0] ?? '', name = l.replace(born, '').replace(/[\s,;]+$/, '').trim();
  return { name, born, age: born ? Number(today.slice(0, 4)) - Number(born.slice(0, 4)) - (today.slice(5) < born.slice(5) ? 1 : 0) : null };
});
const childText = (k) => `${k.name}${k.born ? `, born on ${day(k.born)}${k.age !== null ? `, presently ${k.age} ${k.age === 1 ? 'year' : 'years'} of age` : ''}` : ''}`;
const minors = (d) => kids(d.children, d.today).filter((k) => k.age === null || k.age < 18);

const courtName = (d) => {
  const [division, ...rest] = d.seat.split(','), town = rest.join(',').trim();
  return d.court === 'Regional Court' ? [C(`IN THE REGIONAL COURT FOR THE REGIONAL DIVISION OF ${UP(division.trim())}`), ...(town ? [C(`HELD AT ${UP(town)}`)] : [])]
    : [C('IN THE HIGH COURT OF SOUTH AFRICA'), C(`(${UP(division.trim()).replace(/ DIVISION$/, '')} DIVISION${town ? `, ${UP(town)}` : ''})`)];
};
const heading = (d, title) => [...courtName(d), R(`CASE NO: ${d.caseNo || '____________________'}`), P('In the matter between:'),
  { pair: [UP(d.pName), 'Plaintiff'] }, P(`(Identity number: ${d.pId})`), P('and'), { pair: [UP(d.dName), 'Defendant'] }, P(`(Identity number: ${d.dId})`), { title }];
const dated = (d) => P(`DATED at ${UP(d.place)} on this ______ day of ____________________ 20____.`);
const lawyers = (d) => [P('_______________________________________'), P("PLAINTIFF'S ATTORNEYS"), P(UP(d.firm)), P(d.firmHome), P(d.firmReach), P(`Ref: ${d.attorney}`)];
const signature = (name, role) => [{ gap: 1 }, P('_______________________________________'), P(`${UP(name)}${role ? ` (${role})` : ''}`), P('Signed at ____________________ on ____________________'), P('Witness 1: ____________________     Witness 2: ____________________')];
const PARTIES = ['pName', 'pId', 'dName', 'dId'], CASE = ['court', 'seat', 'caseNo'], FIRM = ['attorney', 'firm', 'firmHome', 'firmReach', 'place'];

export const DOCUMENTS = [
  {
    id: 'summons', title: 'Combined summons: divorce', group: 'Court papers', draft: true, court: true, fields: [...CASE, ...PARTIES, 'dWork', 'dHome', 'days', ...FIRM],
    build: (d) => [...heading(d, 'COMBINED SUMMONS'), ...(d.court === 'Regional Court' ? [P('NOTE: this wording follows the High Court form. The Regional Court has its own form of summons. Check it before use, then delete this line.')] : []),
      P('To the sheriff or his or her deputy:'),
      P(`INFORM ${UP(d.dName)}, ${d.dWork}, of ${d.dHome} (hereinafter called the defendant), that ${UP(d.pName)} (hereinafter called the plaintiff) hereby institutes action against the defendant, in which action the plaintiff claims the relief and on the grounds set out in the particulars annexed hereto.`),
      P('INFORM the defendant further that if the defendant disputes the claim and wishes to defend the action, the defendant shall:'),
      P(`(i) within ${UP(d.days)} days of the service upon the defendant of this summons, file with the registrar of this court notice of intention to defend and serve a copy thereof on the plaintiff's attorneys, which notice shall give an address (not being a post office box or poste restante) for the service upon the defendant of all notices and documents in the action;`),
      P('(ii) thereafter, and within TWENTY days after filing and serving notice of intention to defend as aforesaid, file with the registrar and serve upon the plaintiff a plea, exception, or notice to strike out, with or without a counterclaim.'),
      P('INFORM the defendant further that if the defendant fails to file and serve notice as aforesaid, judgment as claimed may be given against the defendant without further notice, or if, having filed and served such notice, the defendant fails to plead, except, make application to strike out or counterclaim, judgment may be given against the defendant.'),
      P('AND immediately thereafter serve on the defendant a copy of this summons and return the same to the registrar with whatsoever you have done thereupon.'),
      dated(d), P('_______________________________________'), P('REGISTRAR OF THE COURT'), ...lawyers(d)],
  },
  {
    id: 'particulars', title: 'Particulars of claim: divorce', group: 'Court papers', draft: true, court: true, fields: [...CASE, ...PARTIES, 'pWork', 'pHome', 'dWork', 'dHome', 'married', 'marriedAt', 'regime', 'children', 'reasons', 'care', 'support', 'property', ...FIRM],
    build: (d) => {
      const all = minors(d), out = []; let n = 0;
      const point = (text, subs = []) => { n += 1; out.push(P(`${n}. ${text}`), ...subs.map((t, i) => ({ sub: `${n}.${i + 1} ${t}` }))); };
      point(`The plaintiff is ${UP(d.pName)}, an adult ${d.pWork}, identity number ${d.pId}, of ${d.pHome}.`);
      point(`The defendant is ${UP(d.dName)}, an adult ${d.dWork}, identity number ${d.dId}, of ${d.dHome}.`);
      point('The plaintiff and/or the defendant is domiciled in the area of jurisdiction of this court on the date on which this action is instituted.');
      point(`The parties were married to each other on ${day(d.married)} at ${d.marriedAt}, ${d.regime.replace(/^(In|Out)/, (w) => w.toLowerCase())}. The marriage still subsists. A copy of the marriage certificate is annexed.`);
      if (all.length) point(`${all.length === 1 ? 'One minor child was' : `${all.length} minor children were`} born of the marriage, namely:`, all.map((k) => `${childText(k)}.`)); else point('No minor children were born of the marriage.');
      point('The marriage relationship between the parties has broken down irretrievably and there is no reasonable prospect of the restoration of a normal marriage relationship between them. The reasons include the following:', lines(d.reasons));
      if (all.length) point(`It is in the best interests of the minor ${all.length === 1 ? 'child' : 'children'} that the following be ordered on care and contact:`, d.care ? lines(d.care) : ['[Care and contact]']);
      if (d.support) point('The plaintiff claims the following on maintenance:', lines(d.support));
      if (d.regime === REGIMES[0]) point('The parties are married in community of property and the joint estate falls to be divided.', lines(d.property));
      else if (d.regime === REGIMES[1]) point('The marriage is subject to the accrual system in terms of the Matrimonial Property Act 88 of 1984. The plaintiff is entitled to have the accrual of the respective estates determined, and to payment of any amount found to be due.', lines(d.property));
      else if (d.property) point('On property, the plaintiff states the following:', lines(d.property));
      const ask = ['A decree of divorce;', ...(all.length ? ['An order on care, contact and guardianship as set out above;'] : []), ...(d.support ? ['An order for maintenance as set out above;'] : []),
        ...(d.regime === REGIMES[0] ? ['Division of the joint estate;'] : d.regime === REGIMES[1] ? ['An order that the accrual be determined and that the amount found to be due be paid;'] : []), 'Costs of suit, if the action is defended;', 'Further and/or alternative relief.'];
      return [...heading(d, "PLAINTIFF'S PARTICULARS OF CLAIM"), ...out, P('WHEREFORE the plaintiff prays for:'), ...ask.map((t, i) => ({ sub: `(${'abcdefgh'[i]}) ${t}` })), dated(d), ...lawyers(d)];
    },
  },
  {
    id: 'defend', title: 'Notice of intention to defend', group: 'Court papers', draft: true, court: true, fields: [...CASE, ...PARTIES, 'attorney', 'firm', 'firmHome', 'firmReach', 'to', 'place'],
    build: (d) => [...heading(d, 'NOTICE OF INTENTION TO DEFEND'), P('BE PLEASED TO TAKE NOTICE that the defendant intends to defend this action.'), P(`TAKE NOTICE FURTHER that the defendant has appointed the address of the attorneys below, at which the defendant will accept notice and service of all documents in this action.`), dated(d),
      P('_______________________________________'), P("DEFENDANT'S ATTORNEYS"), P(UP(d.firm)), P(d.firmHome), P(d.firmReach), P(`Ref: ${d.attorney}`), P(`TO: The registrar of the court`), P(`AND TO: ${d.to}, the plaintiff's attorneys`)],
  },
  {
    id: 'settlement', title: 'Settlement agreement: divorce', group: 'Court papers', draft: true, court: true, fields: [...CASE, ...PARTIES, 'married', 'marriedAt', 'regime', 'children', 'care', 'support', 'property'],
    build: (d) => {
      const all = minors(d), out = []; let n = 0;
      const part = (title, points) => { n += 1; out.push(H(`${n}. ${title}`), ...points.map((t, i) => P(`${n}.${i + 1} ${t}`))); };
      part('The marriage', [`The parties were married on ${day(d.married)} at ${d.marriedAt}, ${d.regime.replace(/^(In|Out)/, (w) => w.toLowerCase())}.`, 'The marriage has broken down irretrievably and the parties agree that a decree of divorce may be granted.', 'If the court grants a decree of divorce, the parties ask that this agreement be made an order of court.']);
      if (all.length) part('The children', [`The minor ${all.length === 1 ? 'child is' : 'children are'} ${all.map(childText).join('; ')}.`, 'The parties remain co-holders of full parental responsibilities and rights as set out in section 18(2) of the Children\u2019s Act 38 of 2005, subject to what follows.', ...(d.care ? lines(d.care) : ['[Care and contact]'])]);
      part('Maintenance', d.support ? lines(d.support) : ['Neither party claims maintenance from the other.']);
      part('Property, pensions and debts', d.property ? lines(d.property) : ['[Property, pensions and debts]']);
      part('General', ['This agreement is in full and final settlement of all claims between the parties arising from the marriage.', 'No change to this agreement is valid unless it is in writing and signed by both parties, and, where it was made an order of court, varied by the court.', 'Each party had the opportunity to obtain independent legal advice and signs freely and voluntarily.', 'Each party pays their own costs, unless this agreement says otherwise.']);
      return [...heading(d, 'SETTLEMENT AGREEMENT'), ...out, ...signature(d.pName, 'plaintiff'), ...signature(d.dName, 'defendant')];
    },
  },
  {
    id: 'index', title: 'Index and annexures', group: 'Court papers', draft: true, court: true, fields: [...CASE, ...PARTIES, 'annexures', ...FIRM],
    build: (d) => [...heading(d, 'INDEX'), { table: [['Item', 'Document', 'Pages'], ['1', 'Combined summons', ''], ['2', "Plaintiff's particulars of claim", ''], ...lines(d.annexures).map((t, i) => [String(i + 3), `Annexure ${String.fromCharCode(65 + (i % 26))}: ${t}`, ''])] }, dated(d), ...lawyers(d)],
  },
  {
    id: 'affidavit', title: 'Affidavit', group: 'Court papers', draft: true, fields: ['deponent', 'deponentId', 'deponentHome', 'facts'],
    build: (d) => [{ title: 'AFFIDAVIT' }, P(`I, the undersigned, ${UP(d.deponent)}, identity number ${d.deponentId}, of ${d.deponentHome}, do hereby make oath and say:`),
      P('1. The facts in this affidavit are within my own knowledge, unless the context shows otherwise, and are both true and correct.'), ...lines(d.facts).map((t, i) => P(`${i + 2}. ${t}`)), { gap: 1 }, P('_______________________________________'), P(UP(d.deponent)),
      P('I certify that the deponent has acknowledged that he or she knows and understands the contents of this affidavit, which was signed and sworn to or affirmed before me at ____________________ on this ______ day of ____________________ 20____, and that the regulations on the administration of an oath or affirmation were complied with.'),
      P('_______________________________________'), P('COMMISSIONER OF OATHS'), { rows: [['Full names', ''], ['Capacity and area', ''], ['Business address', '']] }],
  },
  {
    id: 'mediate', title: 'Agreement to mediate', group: 'Mediation', draft: true, fields: ['partyA', 'attorneyA', 'partyB', 'attorneyB', 'mediator', 'dispute', 'when', 'how', 'fees'],
    build: (d) => [{ rows: [['First party', d.partyA], ['Their attorney', d.attorneyA], ['Second party', d.partyB], ['Their attorney', d.attorneyB], ['Mediator', d.mediator], ['First session', `${d.when}, by ${d.how.toLowerCase()}`]] },
      H('1. What we will mediate'), ...lines(d.dispute).map(P), H('2. The mediator'), P('The mediator is neutral. The mediator helps the parties to talk and to find their own agreement, does not decide the dispute, and does not give legal advice to either party.'),
      H('3. Taking part'), P('Mediation is voluntary. Each party takes part in good faith and may bring their own attorney. Either party, or the mediator, may end the mediation at any time.'),
      H('4. Confidential and without prejudice'), P('What is said or shown for the mediation is confidential and without prejudice, and may not be used in court, unless the parties agree in writing or the law requires it to be disclosed, for example to protect a child or someone in danger.'),
      H('5. Agreement'), P('Nothing is binding until it is in writing and signed by both parties. Each party should obtain legal advice before signing.'), H('6. Fees'), ...lines(d.fees).map(P), ...signature(d.partyA), ...signature(d.partyB), ...signature(d.mediator, 'mediator')],
  },
  {
    id: 'invite', title: 'Invitation to mediate', group: 'Mediation', fields: ['to', 'toHome', 'partyA', 'dispute', 'payBy', 'signed'],
    build: (d) => [P(d.to), P(d.toHome), H('Invitation to mediate'), P('Good day'), P(`${d.partyA} has asked BBM Legal to invite you to mediation on the following:`), ...lines(d.dispute).map(P), P('Mediation is a private conversation, led by a neutral mediator, in which both sides look for an agreement. It is voluntary. You may bring your attorney, and you do not give up any of your rights by taking part.'), P(`Please tell us by ${day(d.payBy)} whether you will take part. You can reply to this letter, or call or WhatsApp 083 762 7112.`), P('Yours faithfully'), { gap: 1 }, P(d.signed), P('BBM Legal')],
  },
  {
    id: 'record', title: 'Record of what was agreed', group: 'Mediation', draft: true, fields: ['partyA', 'partyB', 'mediator', 'when', 'agreed', 'open'],
    build: (d) => [{ rows: [['First party', d.partyA], ['Second party', d.partyB], ['Mediator', d.mediator], ['Mediation held', d.when]] }, H('Agreed'), ...lines(d.agreed).map((t, i) => P(`${i + 1}. ${t}`)), H('Still open'), ...(d.open ? lines(d.open).map((t, i) => P(`${i + 1}. ${t}`)) : [P('Nothing.')]), P('Each party should obtain legal advice before signing. If there is a court case, the parties\u2019 attorneys will ask that this be made an order of court where that is needed.'), ...signature(d.partyA), ...signature(d.partyB)],
  },
  {
    id: 'allocate', title: 'Attorney allocation letter', group: 'Mediation', fields: ['attorney', 'firm', 'matter', 'partyA', 'partyB', 'signed'],
    build: (d) => [P(d.attorney), P(d.firm), H('Request to take a matter'), P(`Dear ${d.attorney}`), P('We would like to allocate the following matter to you:'), ...lines(d.matter).map(P), { rows: [['Client', d.partyA], ['Other party', d.partyB]] }, P('Please check both names for conflicts and tell us in writing whether you accept. If you accept, the client gives you your mandate directly, and you agree your fees with the client.'), P('Yours faithfully'), { gap: 1 }, P(d.signed), P('BBM Legal')],
  },
  {
    id: 'letter', title: 'Letter', group: 'Letters', fields: ['to', 'toHome', 'subject', 'message', 'signed'],
    build: (d) => [P(d.to), P(d.toHome), H(d.subject), ...lines(d.message).map(P), P('Yours faithfully'), { gap: 1 }, P(d.signed), P('BBM Legal')],
  },
  {
    id: 'demand', title: 'Letter of demand', group: 'Letters', draft: true, fields: ['to', 'toHome', 'partyA', 'claim', 'amount', 'payBy', 'signed'],
    build: (d) => [P(d.to), P(d.toHome), H('Letter of demand'), P('Without prejudice to our client\u2019s rights.'), P(`We write on behalf of ${d.partyA}.`), ...lines(d.claim).map(P), P(`You are asked to pay R ${d.amount} on or before ${day(d.payBy)}.`), P('If you do not pay or reply by then, our client may take further steps without more notice to you, and may ask for interest and costs. If you dispute the claim, tell us why in writing. We can also arrange a mediation.'), P('Yours faithfully'), { gap: 1 }, P(d.signed), P('BBM Legal')],
  },
  {
    id: 'consultation', title: 'Consultation confirmation', group: 'Letters', fields: ['to', 'when', 'how'],
    build: (d) => [P(`Dear ${d.to}`), P(`This confirms your consultation with BBM Legal on ${d.when}, by ${d.how.toLowerCase()}.`), P('Please have the names of both sides and the case number ready, if there is one. To change the time, call or WhatsApp 083 762 7112.'), P('BBM Legal')],
  },
  {
    id: 'authority', title: 'Authority to act', group: 'Letters', draft: true, fields: ['deponent', 'deponentId', 'attorney', 'firm', 'matter'],
    build: (d) => [P(`I, ${d.deponent}, identity number ${d.deponentId}, authorise ${d.attorney} of ${d.firm} to act for me in this matter:`), ...lines(d.matter).map(P), H('Limits'), P('My attorney must have my instructions before settling or ending the matter.'), { rows: [['Signed at', ''], ['Date', ''], ['Signature', ''], ['Witness 1', ''], ['Witness 2', '']] }],
  },
  {
    id: 'checklist', title: 'Document checklist', group: 'Blank forms', auto: true, words: /check ?list|what (documents|papers)|which documents|documents? (do )?i need/i, fields: [],
    build: () => [P('Bring what you have to your first consultation. Come anyway if you do not have everything.'),
      H('About you'), ...L('Your ID document', 'Your marriage certificate', 'Your antenuptial contract, if you signed one'),
      H('About the children'), ...L('Birth certificates', 'School and medical costs', 'Any court order about the children or maintenance'),
      H('About money and property'), ...L('Payslips and bank statements for three months', 'Pension or retirement fund statements', 'Bond, vehicle and account statements', 'A list of what you each own and owe'),
      H('Court papers'), ...L('Anything you received from a court or a sheriff, and the date you received it'), NOTE],
  },
  {
    id: 'client-form', title: 'Client information form', group: 'Blank forms', auto: true, words: /(client|information|intake|personal) (information )?form/i, fields: [],
    build: () => [P('Complete what you can and bring it to your consultation. If you are worried someone may see it, leave it blank and tell us in person.'),
      H('Your details'), F('Full names', 'Phone number', 'Safest way to reach you', 'Home town', 'Work'),
      H('Your marriage'), F('Date and place of marriage', 'In or out of community of property', 'Accrual applies (yes, no or unsure)', 'Date you separated, if you have'),
      H('Children'), F('Names and ages', 'Who they live with now'), H('The other person'), F('Full names', 'Their attorney, if they have one'), NOTE],
  },
  {
    id: 'budget', title: 'Monthly income and expenses form', group: 'Blank forms', auto: true, words: /income|expense|budget|maintenance form/i, fields: [],
    build: () => [P('Fill in the amounts for an ordinary month. Keep slips and statements that support them.'),
      H('Income each month (R)'), F('Salary after deductions', 'Other income', 'Grants or maintenance received', 'Total'),
      H('Expenses each month (R)'), F('Rent or bond', 'Water, electricity and rates', 'Food and household', 'School and childcare', 'Medical', 'Transport', 'Clothing', 'Insurance', 'Debt repayments', 'Other', 'Total'), NOTE],
  },
  {
    id: 'guide', title: 'What to expect in a divorce', group: 'Blank forms', auto: true, words: /what (to|can i|should i) expect|divorce (guide|process|steps)|how does (a )?divorce/i, fields: [],
    build: () => [P('Every matter is different. These are the usual steps.'),
      H('1. First conversation'), P('We hear your story, check for conflicts and explain your options.'),
      H('2. Summons'), P('One spouse asks the court for a divorce by having a summons served on the other by the sheriff.'),
      H('3. Reply'), P('The other spouse has a limited time to say whether they will defend it. The time is written in the summons. Do not wait: get advice as soon as you receive papers.'),
      H('4. Settlement or trial'), P('Many couples agree on the children, maintenance and property, and the court can make that agreement an order. If they cannot agree, a judge or magistrate decides.'),
      H('5. Divorce order'), P('The marriage ends when the court grants the order.'),
      H('If you are not safe'), P('Call the police on 10111, or the Gender-Based Violence Command Centre on 0800 428 428, day and night.'), NOTE],
  },
];
/** The four papers that start a divorce, made as one file. */
export const DIVORCE_SET = ['index', 'summons', 'particulars', 'settlement'];
const byId = (id) => DOCUMENTS.find((d) => d.id === id) ?? (() => { throw new Error('There is no such document'); })();

/** Every detail the chosen documents ask for, once each and in order. */
export const fieldsOf = (ids) => [...new Set(ids.flatMap((id) => byId(id).fields))];
const label = (k) => FIELDS[k][0];
/** Details that are still empty and do matter. */
export const missing = (ids, given) => fieldsOf(ids).filter((k) => !FIELDS[k][2]?.optional && !Array.isArray(FIELDS[k][1]) && !String(given[k] ?? '').trim()).map(label);

/** The blocks of one document. A detail that is missing shows as its name in square brackets. */
export function blocksOf(id, given, today) {
  const doc = byId(id), d = { today };
  for (const k of doc.fields) {
    const [name, kind, extra] = FIELDS[k], v = String(given[k] ?? '').trim().slice(0, 20000);
    d[k] = v || (Array.isArray(kind) ? kind[0] : extra?.optional ? '' : `[${name}]`);
  }
  return [...(doc.draft ? [{ draft: 'DRAFT: an attorney must check and approve this document before it is used.' }] : []),
    ...(doc.court ? [] : [{ brand: day(today) }, ...(doc.group === 'Letters' && !doc.draft || ['invite', 'allocate'].includes(id) ? [] : id === 'affidavit' ? [] : [{ big: doc.title }])]), ...doc.build(d)].filter((b) => b.p !== '');
}

const esc = (s) => String(s ?? '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const run = (t, o = '', font = 'Georgia') => `<w:r><w:rPr><w:rFonts w:ascii="${font}" w:hAnsi="${font}" w:cs="${font}"/>${o}</w:rPr><w:t xml:space="preserve">${esc(t)}</w:t></w:r>`;
const para = (r, o = '') => `<w:p><w:pPr>${o}</w:pPr>${r}</w:p>`;
const border = (c) => ['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map((s) => `<w:${s} w:val="single" w:sz="4" w:space="0" w:color="${c}"/>`).join('');
const table = (widths, rows, look = '') => `<w:tbl><w:tblPr><w:tblW w:w="9026" w:type="dxa"/>${look}<w:tblLayout w:type="fixed"/><w:tblCellMar><w:left w:w="140" w:type="dxa"/><w:right w:w="140" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>${widths.map((w) => `<w:gridCol w:w="${w}"/>`).join('')}</w:tblGrid>${rows.map((cells) => `<w:tr>${cells.map((c, i) => `<w:tc><w:tcPr><w:tcW w:w="${widths[i]}" w:type="dxa"/></w:tcPr>${c}</w:tc>`).join('')}</w:tr>`).join('')}</w:tbl>${para('')}`;
const LINE = '<w:spacing w:after="160" w:line="320" w:lineRule="auto"/>', cellText = (t, o = '') => para(run(t, `${o}<w:sz w:val="22"/>`), '<w:spacing w:before="90" w:after="90"/>');
const LINED = `<w:tblBorders>${border('8F8F8F')}</w:tblBorders>`;
const WORD = {
  h: (t) => para(run(t, '<w:b/><w:sz w:val="24"/>'), '<w:keepNext/><w:spacing w:before="280" w:after="100"/>'),
  p: (t) => para(run(t, '<w:sz w:val="22"/>'), (/^_{20}/.test(t) ? '<w:keepNext/>' : '') + LINE), // a signature line stays with its name
  gap: () => para('', '<w:spacing w:before="240"/>'),
  sub: (t) => para(run(t, '<w:sz w:val="22"/>'), `${LINE}<w:ind w:left="720"/>`),
  c: (t) => para(run(t, '<w:b/><w:sz w:val="24"/>'), '<w:spacing w:after="40"/><w:jc w:val="center"/>'),
  r: (t) => para(run(t, '<w:b/><w:sz w:val="22"/>'), '<w:spacing w:before="240" w:after="240"/><w:jc w:val="right"/>'),
  title: (t) => para(run(t, '<w:b/><w:sz w:val="26"/>'), `<w:pBdr><w:top w:val="single" w:sz="8" w:space="8" w:color="000000"/><w:bottom w:val="single" w:sz="8" w:space="8" w:color="000000"/></w:pBdr><w:spacing w:before="280" w:after="320"/><w:jc w:val="center"/>`),
  big: (t) => para(run(t, '<w:color w:val="0F1F3D"/><w:sz w:val="40"/>'), '<w:spacing w:after="200"/>'),
  li: (t) => para(run(`\u2610  ${t}`, '<w:sz w:val="22"/>'), '<w:spacing w:after="80"/><w:ind w:left="360" w:hanging="360"/>'),
  draft: (t) => para(run(t, '<w:b/><w:color w:val="9C1C1C"/><w:sz w:val="18"/>'), '<w:spacing w:after="240"/>'),
  brand: (t) => para(run('BBM LEGAL', '<w:b/><w:color w:val="8A6A12"/><w:spacing w:val="60"/><w:sz w:val="26"/>')) + para(run(`083 762 7112   |   enquiries@bbm.africa   |   ${t}`, '<w:color w:val="5D6677"/><w:sz w:val="18"/>'), '<w:pBdr><w:bottom w:val="single" w:sz="8" w:space="8" w:color="C9A227"/></w:pBdr><w:spacing w:after="320"/>'),
  pair: ([a, b]) => table([6400, 2626], [[cellText(a, '<w:b/>'), para(run(b, '<w:b/><w:sz w:val="22"/>'), '<w:spacing w:before="90" w:after="90"/><w:jc w:val="right"/>')]]).replace(/<w:p><w:pPr><\/w:pPr><\/w:p>$/, para('', '<w:spacing w:after="0" w:line="120" w:lineRule="exact"/>')),
  rows: (rows) => table([3400, 5626], rows.map(([l, v]) => [cellText(l, '<w:b/>'), cellText(v)]), LINED),
  table: (rows) => table([1000, 6626, 1400], rows.map((r, i) => r.map((c) => cellText(c, i ? '' : '<w:b/>'))), LINED),
};
const word = (b) => { const [k, v] = Object.entries(b)[0]; return WORD[k](v); };

const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>', PKG = 'http://schemas.openxmlformats.org/package/2006', OFF = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships', W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';

/** One Word file: { name, title, type, bytes }. Several documents each start on a new page. */
export function makeDocument(ids, given, today) {
  const list = [ids].flat(), title = list.length > 1 ? 'Divorce papers' : byId(list[0]).title;
  const body = list.map((id) => blocksOf(id, given, today).map(word).join('')).join('<w:p><w:r><w:br w:type="page"/></w:r></w:p>');
  const footer = `${XML}<w:ftr ${W}><w:p><w:pPr><w:jc w:val="center"/></w:pPr><w:r><w:rPr><w:sz w:val="18"/></w:rPr><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:rPr><w:sz w:val="18"/></w:rPr><w:instrText xml:space="preserve"> PAGE </w:instrText></w:r><w:r><w:rPr><w:sz w:val="18"/></w:rPr><w:fldChar w:fldCharType="end"/></w:r></w:p></w:ftr>`;
  return {
    name: `BBM-${list.length > 1 ? 'divorce-papers' : list[0]}-${today}.docx`, title, type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    bytes: zip({
      '[Content_Types].xml': `${XML}<Types xmlns="${PKG}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/footer1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/></Types>`,
      '_rels/.rels': `${XML}<Relationships xmlns="${PKG}/relationships"><Relationship Id="r1" Type="${OFF}/officeDocument" Target="word/document.xml"/></Relationships>`,
      'word/_rels/document.xml.rels': `${XML}<Relationships xmlns="${PKG}/relationships"><Relationship Id="r1" Type="${OFF}/footer" Target="footer1.xml"/></Relationships>`,
      'word/footer1.xml': footer,
      'word/document.xml': `${XML}<w:document ${W} xmlns:r="${OFF}"><w:body>${body}<w:sectPr><w:footerReference w:type="default" r:id="r1"/><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1300" w:right="1440" w:bottom="1300" w:left="1440" w:header="700" w:footer="700" w:gutter="0"/></w:sectPr></w:body></w:document>`,
    }),
  };
}

const CRC = Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
const crc32 = (u8) => { let c = ~0; for (const b of u8) c = CRC[(c ^ b) & 255] ^ (c >>> 8); return ~c >>> 0; };

/** Word and Excel files are zips. These are tiny, so they are stored without compression. */
export function zip(files) {
  const enc = new TextEncoder(), local = [], central = [];
  let at = 0;
  const head = (sig, size, fill) => { const v = new DataView(new ArrayBuffer(size)); v.setUint32(0, sig, true); fill(v); return new Uint8Array(v.buffer); };
  for (const [name, text] of Object.entries(files)) {
    const n = enc.encode(name), data = enc.encode(text), crc = crc32(data);
    const common = (v, o) => { v.setUint16(o, 20, true); v.setUint16(o + 2, 0x800, true); v.setUint16(o + 8, 0x21, true); v.setUint32(o + 10, crc, true); v.setUint32(o + 14, data.length, true); v.setUint32(o + 18, data.length, true); v.setUint16(o + 22, n.length, true); };
    local.push(head(0x04034b50, 30, (v) => common(v, 4)), n, data);
    central.push(head(0x02014b50, 46, (v) => { v.setUint16(4, 20, true); common(v, 6); v.setUint32(42, at, true); }), n);
    at += 30 + n.length + data.length;
  }
  const size = central.reduce((s, p) => s + p.length, 0), count = Object.keys(files).length;
  const parts = [...local, ...central, head(0x06054b50, 22, (v) => { v.setUint16(8, count, true); v.setUint16(10, count, true); v.setUint32(12, size, true); v.setUint32(16, at, true); })];
  const out = new Uint8Array(at + size + 22);
  let o = 0; for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
}
