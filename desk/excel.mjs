/** The Excel file of a day's leads. A new workbook each time, with text cells only, so nothing in it can run as a formula. */
import { zip } from './documents.mjs';

export const phone = (n) => n ? `0${n.slice(0, 2)} ${n.slice(2, 5)} ${n.slice(5)}` : '';
export const fullDay = (d) => new Date(`${d}T12:00:00Z`).toLocaleDateString('en-ZA', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const esc = (v) => String(v ?? '').replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>', PKG = 'http://schemas.openxmlformats.org/package/2006', OFF = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships', MAIN = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
// Heading, width, what the cell shows, and where it leads.
const COLUMNS = [
  ['No.', 6, (r, i) => i + 1], ['Law firm', 40, (r) => r.firm], ['Town', 20, (r) => r.town], ['Province', 17, (r) => r.province],
  ['Email', 38, (r) => r.email, (r) => `mailto:${r.email}`], ['WhatsApp number', 18, (r) => phone(r.number)],
  ['How sure', 32, (r) => r.sure ? 'WhatsApp shown on their website' : 'Cell number, try WhatsApp'], ['Open chat', 13, () => 'Open chat', (r) => `https://wa.me/27${r.number}`],
  ['Other phone', 15, (r) => r.other], ['Website', 36, (r) => r.site, (r) => /^https?:\/\//i.test(r.site) ? r.site : ''], ['Where found', 36, (r) => r.found], ['Status', 14, () => 'New'], ['Notes', 36, () => ''],
];
export function leadsBook(rows, day) {
  const links = [], at = (c, r) => `${String.fromCharCode(65 + c)}${r}`, last = rows.length + 1, end = `${at(COLUMNS.length - 1, last)}`;
  const cell = (ref, v, s) => typeof v === 'number' ? `<c r="${ref}" s="${s}"><v>${v}</v></c>` : `<c r="${ref}" s="${s}" t="inlineStr"><is><t xml:space="preserve">${esc(v)}</t></is></c>`;
  const lines = rows.map((r, i) => `<row r="${i + 2}">${COLUMNS.map(([, , show, link], c) => { const to = link?.(r); if (to) links.push([at(c, i + 2), to]); return cell(at(c, i + 2), show(r, i), to ? 2 : 0); }).join('')}</row>`).join('');
  const sheet = `${XML}<worksheet xmlns="${MAIN}" xmlns:r="${OFF}"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><sheetViews><sheetView workbookViewId="0"><pane xSplit="2" ySplit="1" topLeftCell="C2" activePane="bottomRight" state="frozen"/></sheetView></sheetViews>`
    + `<cols>${COLUMNS.map(([, w], i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols><sheetData><row r="1">${COLUMNS.map(([t], c) => cell(at(c, 1), t, 1)).join('')}</row>${lines}<row r="${last + 2}">${cell(`B${last + 2}`, 'Business details: Overture Maps Foundation and OpenStreetMap contributors, and the firms\u2019 own websites. The law (POPIA) allows one message to ask permission.', 3)}</row></sheetData>`
    + `<autoFilter ref="A1:${end}"/><dataValidations count="1"><dataValidation type="list" allowBlank="1" showErrorMessage="1" sqref="L2:L${last}"><formula1>"New,Asked,Said yes,Said no,Client"</formula1></dataValidation></dataValidations>`
    + `<hyperlinks>${links.map(([ref], i) => `<hyperlink ref="${ref}" r:id="h${i}"/>`).join('')}</hyperlinks><pageSetup paperSize="9" orientation="landscape" fitToHeight="0"/></worksheet>`;
  const font = (more, colour) => `<font>${more}<sz val="11"/><color rgb="FF${colour}"/><name val="Calibri"/></font>`, top = '<alignment vertical="top" wrapText="1"/>';
  return {
    name: `BBM-leads-${day}.xlsx`, type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    bytes: zip({
      '[Content_Types].xml': `${XML}<Types xmlns="${PKG}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`,
      '_rels/.rels': `${XML}<Relationships xmlns="${PKG}/relationships"><Relationship Id="r1" Type="${OFF}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
      'xl/workbook.xml': `${XML}<workbook xmlns="${MAIN}" xmlns:r="${OFF}"><sheets><sheet name="Leads ${day}" sheetId="1" r:id="r1"/></sheets><definedNames><definedName name="_xlnm._FilterDatabase" localSheetId="0" hidden="1">'Leads ${day}'!$A$1:$${end.replace(/\d+/, '')}$${last}</definedName></definedNames></workbook>`,
      'xl/_rels/workbook.xml.rels': `${XML}<Relationships xmlns="${PKG}/relationships"><Relationship Id="r1" Type="${OFF}/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="r2" Type="${OFF}/styles" Target="styles.xml"/></Relationships>`,
      'xl/worksheets/_rels/sheet1.xml.rels': `${XML}<Relationships xmlns="${PKG}/relationships">${links.map(([, to], i) => `<Relationship Id="h${i}" Type="${OFF}/hyperlink" Target="${esc(to)}" TargetMode="External"/>`).join('')}</Relationships>`,
      'xl/worksheets/sheet1.xml': sheet,
      'xl/styles.xml': `${XML}<styleSheet xmlns="${MAIN}"><fonts count="3">${font('', '0B1222')}${font('<b/>', 'FFFFFF')}${font('<u/>', '26407C')}</fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF0D1C40"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="4"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1">${top}</xf><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/><xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1">${top}</xf><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/></cellXfs></styleSheet>`,
    }),
  };
}
