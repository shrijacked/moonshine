/* A real .xlsx with no library: the few XML parts of one sheet, put in a zip whose files are stored as they are. Numbers stay
   numbers and days stay days, the head row is bold and stays in place, and each column is as wide as what it holds. */

export type Style = "text" | "head" | "date" | "datetime" | "money" | "pct" | "number";
export type Cell = { v: string | number | Date | null; style?: Style };

const STYLES: Style[] = ["text", "head", "date", "datetime", "money", "pct", "number"];
/* the number formats of our own; 0 is "as typed" and 3 is "#,##0" in the format itself */
const FORMAT: Partial<Record<Style, number>> = { date: 164, datetime: 165, money: 166, pct: 167, number: 0 };

const xml = (s: string) =>
  s
    /* oxlint-disable-next-line no-control-regex -- XML takes none of these */
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

/** the letters of a column: A, B, … Z, AA */
export const letters = (i: number): string =>
  (i >= 26 ? letters(Math.floor(i / 26) - 1) : "") + String.fromCharCode(65 + (i % 26));

/** a day as the sheet counts it: days since 30 December 1899, by the clock of the person */
export const serial = (d: Date) => (d.getTime() - d.getTimezoneOffset() * 60000) / 86400000 + 25569;

function cell(c: Cell, ref: string) {
  const s = STYLES.indexOf(c.style ?? (c.v instanceof Date ? "date" : "text"));
  if (c.v === null || c.v === "") return "";
  if (typeof c.v === "number") return `<c r="${ref}" s="${s}"><v>${c.v}</v></c>`;
  if (c.v instanceof Date) return `<c r="${ref}" s="${s}"><v>${serial(c.v)}</v></c>`;
  return `<c r="${ref}" s="${s}" t="inlineStr"><is><t xml:space="preserve">${xml(c.v.slice(0, 32000))}</t></is></c>`;
}

const width = (head: string, column: Cell[]) =>
  Math.min(
    60,
    Math.max(
      8,
      head.length + 3,
      ...column.map(c => (c.v instanceof Date ? (c.style === "datetime" ? 18 : 13) : String(c.v ?? "").length + 2))
    )
  );

const sheetXml = (head: string[], lines: Cell[][]) => {
  const rows = [head.map(v => ({ v, style: "head" as const })), ...lines]
    .map((line, r) => `<row r="${r + 1}">${line.map((c, i) => cell(c, `${letters(i)}${r + 1}`)).join("")}</row>`)
    .join("");
  const cols = head
    .map((h, i) => {
      const w = width(
        h,
        lines.map(l => l[i] ?? { v: "" })
      );
      return `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`;
    })
    .join("");
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><sheetFormatPr defaultRowHeight="15"/><cols>${cols}</cols><sheetData>${rows}</sheetData></worksheet>`;
};

const stylesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="4"><numFmt numFmtId="164" formatCode="d mmm yyyy"/><numFmt numFmtId="165" formatCode="d mmm yyyy hh:mm"/><numFmt numFmtId="166" formatCode="&quot;€&quot; #,##0"/><numFmt numFmtId="167" formatCode="0&quot;%&quot;"/></numFmts><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="${STYLES.length}">${STYLES.map(
  s =>
    `<xf numFmtId="${FORMAT[s] ?? 0}" fontId="${s === "head" ? 1 : 0}" fillId="0" borderId="0" applyNumberFormat="1"/>`
).join("")}</cellXfs></styleSheet>`;

const parts = (name: string, sheet: string): [string, string][] => [
  [
    "[Content_Types].xml",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`
  ],
  [
    "_rels/.rels",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`
  ],
  [
    "xl/workbook.xml",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="${xml(name.replace(/[\\/?*[\]:]/g, " ").slice(0, 31) || "Sheet1")}" sheetId="1" r:id="rId1"/></sheets></workbook>`
  ],
  [
    "xl/_rels/workbook.xml.rels",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`
  ],
  ["xl/styles.xml", stylesXml],
  ["xl/worksheets/sheet1.xml", sheet]
];

const CRC = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc32 = (b: Uint8Array) => {
  let c = 0xffffffff;
  for (const x of b) c = (CRC[(c ^ x) & 255] ?? 0) ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
/** numbers of two or four bytes, the low byte first */
const bytes = (...fields: [number, 2 | 4][]) => {
  const out = new Uint8Array(fields.reduce((n, [, size]) => n + size, 0)),
    view = new DataView(out.buffer);
  let at = 0;
  for (const [v, size] of fields) {
    if (size === 2) view.setUint16(at, v, true);
    else view.setUint32(at, v, true);
    at += size;
  }
  return out;
};

/** a zip of files stored as they are */
export function zip(files: [string, string][]): Uint8Array<ArrayBuffer> {
  const enc = new TextEncoder(),
    body: Uint8Array[] = [],
    index: Uint8Array[] = [];
  let at = 0;
  for (const [name, content] of files) {
    const n = enc.encode(name),
      data = enc.encode(content),
      crc = crc32(data),
      /* version 20, names in UTF-8, stored, no date */
      same: [number, 2 | 4][] = [
        [20, 2],
        [0x0800, 2],
        [0, 2],
        [0, 2],
        [0x21, 2],
        [crc, 4],
        [data.length, 4],
        [data.length, 4],
        [n.length, 2],
        [0, 2]
      ];
    body.push(bytes([0x04034b50, 4], ...same), n, data);
    index.push(bytes([0x02014b50, 4], [20, 2], ...same, [0, 2], [0, 2], [0, 2], [0, 4], [at, 4]), n);
    at += 30 + n.length + data.length;
  }
  const size = index.reduce((s, x) => s + x.length, 0),
    end = bytes([0x06054b50, 4], [0, 2], [0, 2], [files.length, 2], [files.length, 2], [size, 4], [at, 4], [0, 2]),
    all = [...body, ...index, end],
    out = new Uint8Array(all.reduce((s, x) => s + x.length, 0));
  let put = 0;
  for (const x of all) {
    out.set(x, put);
    put += x.length;
  }
  return out;
}

export const xlsx = (name: string, head: string[], lines: Cell[][]) => zip(parts(name, sheetXml(head, lines)));
