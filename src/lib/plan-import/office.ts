import { extractEntry } from "@/lib/garmin/zip";

/**
 * Testo da Excel (.xlsx) e Word (.docx), senza librerie esterne: sono zip di
 * XML. Si tiene la disposizione (righe e colonne, tabelle) perché spesso è
 * proprio la griglia a dire quale esercizio va in quale giorno.
 */

const MAX_SHEETS = 20;
const MAX_ROWS_PER_SHEET = 2000;
const MAX_COLUMNS = 60;
export const MAX_TEXT_CHARS = 200_000;

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };

export function decodeXml(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (whole, code: string) => {
    if (code[0] === "#") {
      const n = code[1].toLowerCase() === "x" ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10);
      return Number.isFinite(n) && n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : "";
    }
    return ENTITIES[code] ?? whole;
  });
}

const readEntry = (buf: Buffer, name: string): string | null => extractEntry(buf, (n) => n === name)?.data.toString("utf8") ?? null;

/** Testo di tutti i nodi <t> (o <w:t>) di un frammento XML */
const textNodes = (xml: string, tag: string) =>
  Array.from(xml.matchAll(new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${tag}>`, "g")), (m) => decodeXml(m[1])).join("");

function sharedStrings(buf: Buffer): string[] {
  const xml = readEntry(buf, "xl/sharedStrings.xml");
  if (!xml) return [];
  return Array.from(xml.matchAll(/<si>([\s\S]*?)<\/si>/g), (m) => textNodes(m[1], "t"));
}

/** "AB12" → 27 (colonne da 0) */
export function columnIndex(ref: string): number {
  const letters = ref.match(/^[A-Z]+/)?.[0] ?? "A";
  return letters.split("").reduce((n, ch) => n * 26 + (ch.charCodeAt(0) - 64), 0) - 1;
}

function cellValue(attrs: string, inner: string, strings: string[]): string {
  const type = attrs.match(/\bt="([^"]+)"/)?.[1];
  if (type === "inlineStr") return textNodes(inner, "t");
  const value = inner.match(/<v>([\s\S]*?)<\/v>/)?.[1];
  if (value == null) return "";
  if (type === "s") return strings[Number(value)] ?? "";
  return decodeXml(value);
}

/** Un foglio come righe di celle separate da tab, con le colonne vuote mantenute */
export function sheetToText(xml: string, strings: string[]): string {
  const lines: string[] = [];
  for (const row of Array.from(xml.matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>/g)).slice(0, MAX_ROWS_PER_SHEET)) {
    const cells: string[] = [];
    let next = 0;
    for (const cell of row[1].matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const ref = cell[1].match(/\br="([A-Z]+)\d+"/)?.[1];
      const col = ref ? columnIndex(ref) : next;
      if (col >= MAX_COLUMNS) continue;
      while (cells.length < col) cells.push("");
      cells[col] = cellValue(cell[1], cell[2] ?? "", strings).replace(/\s+/g, " ").trim();
      next = col + 1;
    }
    while (cells.length && !cells[cells.length - 1]) cells.pop();
    lines.push(cells.join("\t"));
  }
  while (lines.length && !lines[lines.length - 1]) lines.pop();
  return lines.join("\n");
}

/** Fogli nell'ordine del file, con il loro nome */
function sheetList(buf: Buffer): { name: string; path: string }[] {
  const workbook = readEntry(buf, "xl/workbook.xml") ?? "";
  const rels = readEntry(buf, "xl/_rels/workbook.xml.rels") ?? "";
  const targets = new Map(
    Array.from(rels.matchAll(/<Relationship\b[^>]*>/g), (m) => [m[0].match(/\bId="([^"]+)"/)?.[1], m[0].match(/\bTarget="([^"]+)"/)?.[1]])
  );
  return Array.from(workbook.matchAll(/<sheet\b[^>]*>/g))
    .map((m) => {
      const name = decodeXml(m[0].match(/\bname="([^"]*)"/)?.[1] ?? "Foglio");
      const target = targets.get(m[0].match(/\br:id="([^"]+)"/)?.[1]);
      if (!target) return null;
      const path = target.startsWith("/") ? target.slice(1) : `xl/${target.replace(/^\.\//, "")}`;
      return { name, path };
    })
    .filter((s): s is { name: string; path: string } => s !== null)
    .slice(0, MAX_SHEETS);
}

export function xlsxToText(buf: Buffer): string {
  const strings = sharedStrings(buf);
  const parts = sheetList(buf).map(({ name, path }) => {
    const xml = readEntry(buf, path);
    const text = xml ? sheetToText(xml, strings) : "";
    return text ? `## Foglio «${name}»\n${text}` : "";
  });
  return parts.filter(Boolean).join("\n\n").slice(0, MAX_TEXT_CHARS);
}

/** Paragrafi e tabelle di Word: celle separate da tab, righe a capo */
export function docxXmlToText(xml: string): string {
  const body = xml
    .replace(/<w:tab\/>/g, "\t")
    .replace(/<w:br\/>/g, "\n")
    .replace(/<\/w:tc>/g, "\t")
    .replace(/<\/w:p>/g, "\n")
    .replace(/<\/w:tr>/g, "\n");
  return decodeXml(body.replace(/<[^>]+>/g, ""))
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
    .slice(0, MAX_TEXT_CHARS);
}

export function docxToText(buf: Buffer): string {
  const xml = readEntry(buf, "word/document.xml");
  return xml ? docxXmlToText(xml) : "";
}

export const isXlsx = (buf: Buffer) => extractEntry(buf, (n) => n === "xl/workbook.xml") !== null;
export const isDocx = (buf: Buffer) => extractEntry(buf, (n) => n === "word/document.xml") !== null;
