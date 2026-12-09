import { pageText } from "./content";
import { PdfDocument, type Inflate } from "./document";
import { isRef, type PdfDict, type PdfValue } from "./lexer";

/**
 * Testo di un PDF, pagina per pagina, senza librerie esterne. Gira nel
 * browser e sul server: la decompressione (zlib) arriva da fuori.
 * Basta per i PDF esportati da Google Docs, Word, Pages, Excel; i PDF
 * scansionati non hanno testo e restituiscono pagine vuote.
 */

export type { Inflate } from "./document";

export interface PdfText {
  pageCount: number;
  pages: string[];
  encrypted: boolean;
}

const MAX_PAGES = 400;

interface PageRef {
  page: PdfDict;
  resources: PdfDict | null;
}

function collectPages(doc: PdfDocument, node: PdfValue | undefined, inherited: PdfDict | null, out: PageRef[], seen: Set<number>) {
  if (out.length >= MAX_PAGES) return;
  if (isRef(node)) {
    if (seen.has(node.ref)) return;
    seen.add(node.ref);
  }
  const dict = doc.dict(node);
  if (!dict) return;
  const resources = doc.dict(dict.get("Resources")) ?? inherited;
  const kids = doc.resolve(dict.get("Kids"));
  if (doc.typeOf(dict) === "Pages" || Array.isArray(kids)) {
    if (Array.isArray(kids)) for (const kid of kids) collectPages(doc, kid, resources, out, seen);
    return;
  }
  out.push({ page: dict, resources });
}

export async function extractPdfText(bytes: Uint8Array, inflate: Inflate): Promise<PdfText> {
  const doc = await PdfDocument.open(bytes, inflate);
  if (doc.encrypted) return { pageCount: 0, pages: [], encrypted: true };
  const pages: PageRef[] = [];
  collectPages(doc, doc.catalog()?.get("Pages"), null, pages, new Set());
  const texts: string[] = [];
  for (const { page, resources } of pages) {
    texts.push(await pageText(doc, page, resources).catch(() => ""));
  }
  return { pageCount: pages.length, pages: texts, encrypted: false };
}
