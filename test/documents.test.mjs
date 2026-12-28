// node --test   The people here are made up.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DIVORCE_FIELDS, checks, divorceSet, rowsOf } from '../desk/divorce.mjs';
import { DOCUMENTS, blocksOf, fieldsOf, filled, makeDocument, missing } from '../desk/documents.mjs';
import { makePdf } from '../desk/pdf.mjs';

const today = '2026-12-28', J = JSON.stringify;
export const CASE = {
  seat: 'Gauteng, Pretoria', pName: 'Lerato Example Nkosi', pId: '8503150123088', pSex: 'Female', pWork: 'teacher', pEmployer: 'Example Primary School, employee 1001', pHome: '12 Example Street, Pretoria',
  dName: 'Sipho Example Nkosi', dId: '8207215123084', dSex: 'Male', dWork: 'engineer', dHome: '34 Sample Road, Centurion', married: '2012-04-14', marriedAt: 'Pretoria',
  children: J([{ name: 'Thabo Nkosi', born: '2015-02-03', id: '1502035123081', sex: 'Boy', school: 'Example Primary', amount: '3500' }, { name: 'Naledi Nkosi', born: '2018-09-20', sex: 'Girl', amount: '2 750,50' }]),
  childPay: 'Defendant pays', assets: J([{ kind: 'House or land', about: 'Erf 100 Example Park', where: '12 Example Street, Pretoria', number: 'T1/2013', value: '1850000', to: 'Plaintiff' }, { kind: 'Vehicle', about: 'Toyota Corolla 2019', number: 'AB 12 CD GP', value: '210000', to: 'Defendant' }, { kind: 'Furniture', about: 'Household furniture', to: 'Shared equally' }, { kind: 'Investment or policy', about: 'Unit trust', where: 'Example Bank', value: '90000', to: 'Sold, and the money shared equally' }]),
  debts: J([{ owed: 'Example Bank', about: 'a personal loan', number: '555', value: '45000', to: 'Defendant' }]), dFund: 'the Example Pension Fund, member 77', dShare: '50',
  annexures: J([{ kind: 'Marriage certificate', pages: '1', seen: 'Yes' }, { kind: 'Birth certificate', about: 'Thabo' }, { kind: 'Birth certificate', about: 'Naledi' }, { kind: 'Title deed' }, { kind: 'Pension fund statement' }]),
  attorney: 'A Example', firm: 'Example Attorneys', firmHome: '1 Court Street, Pretoria', firmReach: '012 000 0000, office@example.com', place: 'Pretoria',
};
const read = (id, given) => J(blocksOf(id, filled([id], given), today)).replace(/\\u000[23]/g, '').replace(/\u00a0/g, ' ');
const all = (given) => divorceSet(given).map((id) => read(id, given)).join('\n');

test('a settled divorce has seven papers and leaves nothing open', () => {
  const ids = divorceSet(CASE);
  assert.deepEqual(ids, ['index', 'summons', 'particulars', 'settlement', 'no-objection', 'set-down', 'annexure-list']);
  assert.deepEqual(missing(ids, filled(ids, CASE)), []);
  assert.deepEqual(checks(filled(ids, CASE), today), []);
  assert.doesNotMatch(all(CASE).replace(/^\[|\]$/gm, ''), /undefined|NaN|\[[A-Z][a-z]/);
});
test('an opposed divorce claims no settlement', () => {
  const given = { ...CASE, opposed: 'Opposed' };
  assert.deepEqual(divorceSet(given), ['index', 'summons', 'particulars', 'annexure-list']);
  assert.doesNotMatch(all(given), /settlement agreement|have settled/i);
});
test('names, amounts, annexures and pensions land in the right clauses', () => {
  const p = read('particulars', CASE), s = read('settlement', CASE);
  assert.match(p, /Thabo Nkosi, identity number 150203 5123 08 1, born on 3 February 2015, now 11 years old, a boy, at school at Example Primary\. A copy of the birth certificate is annexed, marked Annexure “B”/);
  assert.match(s, /R 3 500\.00 \(three thousand five hundred rand\) each month/); assert.match(s, /R 2 750\.50 \(two thousand seven hundred and fifty rand and fifty cents\)/);
  assert.match(s, /Erf 100 Example Park[^{]*becomes the sole property of the plaintiff/); assert.match(s, /50% of the defendant’s pension interest/);
  assert.match(p, /section 7\(8\)\(a\)/); assert.doesNotMatch(p, /misconduct/);
});
test('the accrual is worked out', () => {
  const s = read('settlement', { ...CASE, regime: DIVORCE_FIELDS.regime[1][1], pStart: '100000', pNow: '300000', dStart: '50 000', dNow: '1,050,000' });
  assert.match(s, /difference between the accruals is R 800 000\.00, and half of it is R 400 000\.00/); assert.match(s, /The defendant pays R 400 000\.00 \(four hundred thousand rand\) to the plaintiff/);
});
test('no pension share where section 7(7)(c) excludes it', () => {
  const given = { ...CASE, regime: DIVORCE_FIELDS.regime[1][2] };
  assert.doesNotMatch(all(given), /pension interest/); assert.match(checks(filled(['particulars'], given), today).join(), /7\(7\)\(c\)/);
  assert.match(all({ ...given, married: '1983-05-01' }), /pension interest/);
});
test('customary marriages and civil unions name their own Acts', () => {
  assert.match(read('particulars', { ...CASE, kind: 'Customary marriage' }), /Recognition of Customary Marriages Act 120 of 1998/); assert.match(read('particulars', { ...CASE, kind: 'Civil union' }), /Civil Union Act 17 of 2006/);
});
test('matters saved before the lists still open', () => {
  assert.deepEqual(rowsOf('children', 'Lerato Nkosi, 2017-03-20'), [{ name: 'Lerato Nkosi', born: '2017-03-20' }]);
  assert.deepEqual(rowsOf('annexures', 'Marriage certificate\nLobola letter'), [{ kind: 'Marriage certificate' }, { kind: 'Other document', about: 'Lobola letter' }]);
});
test('every document makes a Word file and a PDF, empty or full, and typed text cannot break them', () => {
  for (const given of [{}, CASE, { ...CASE, pName: '<w:p> & \u0002"x', to: '<b>' }]) for (const d of DOCUMENTS) {
    const f = filled([d.id], given), text = new TextDecoder().decode(makeDocument(d.id, f, today).bytes);
    assert.match(text, /<\/w:document>/, d.id); assert.doesNotMatch(text, /<w:p> &|undefined|[\u0002\u0003](?=[^<]*<\/w:t>)(?!P)/, d.id);
    assert.equal(/DRAFT: an attorney must check/.test(text), !!d.draft, d.id); assert.equal(new TextDecoder().decode(makePdf(d.id, f, today).bytes.slice(0, 8)), '%PDF-1.4');
  }
  assert.ok(fieldsOf(divorceSet({})).every((k) => k in DIVORCE_FIELDS));
});
