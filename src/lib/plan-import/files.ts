import { isZip } from "@/lib/garmin/zip";
import { inflateNode } from "@/lib/pdf-text/inflate-node";
import { docxToText, isDocx, isXlsx, xlsxToText } from "./office";
import { MAX_SCANNED_PAGES, pdfPlanText } from "./pdf";

/**
 * File caricati → contenuto per il modello. Il tipo si riconosce dai primi
 * byte, non dal nome o dal content-type dichiarato dal browser.
 */

/**
 * Vercel accetta al massimo ~4,5 MB per richiesta: le foto si riducono e i
 * PDF con testo diventano testo già nel browser, quindi i file originali
 * possono essere più grandi.
 */
export const MAX_TOTAL_BYTES = 4 * 1024 * 1024;
export const MAX_FILES = 6;

export type ImageMediaType = "image/png" | "image/jpeg" | "image/webp" | "image/gif";

export type ImportSource =
  | { kind: "pdf"; name: string; base64: string }
  | { kind: "image"; name: string; mediaType: ImageMediaType; base64: string }
  | { kind: "text"; name: string; text: string };

export class UnsupportedFileError extends Error {}

const startsWith = (buf: Buffer, bytes: number[], offset = 0) => bytes.every((b, i) => buf[offset + i] === b);

function imageType(buf: Buffer): ImageMediaType | null {
  if (startsWith(buf, [0x89, 0x50, 0x4e, 0x47])) return "image/png";
  if (startsWith(buf, [0xff, 0xd8, 0xff])) return "image/jpeg";
  if (startsWith(buf, [0x47, 0x49, 0x46, 0x38])) return "image/gif";
  if (startsWith(buf, [0x52, 0x49, 0x46, 0x46]) && startsWith(buf, [0x57, 0x45, 0x42, 0x50], 8)) return "image/webp";
  return null;
}

const isPdf = (buf: Buffer) => startsWith(buf, [0x25, 0x50, 0x44, 0x46]);
/** Excel 97-2003 (.xls) e Word .doc: formato binario OLE */
const isOle = (buf: Buffer) => startsWith(buf, [0xd0, 0xcf, 0x11, 0xe0]);

/** Somma dei testi inviati al modello: oltre, il piano va caricato a parti */
export const MAX_TOTAL_TEXT_CHARS = 250_000;

const tooLong = (name: string) =>
  new UnsupportedFileError(`«${name}» è troppo lungo da leggere in una volta: carica solo le pagine di qualche settimana.`);

/**
 * Testo semplice (CSV, TXT, e i PDF già convertiti nel telefono): UTF-8 valido
 * e senza byte di controllo. Mai tagliato: un piano incompleto è peggio di un errore.
 */
function plainText(name: string, buf: Buffer): string | null {
  const text = buf.toString("utf8");
  if (text.includes("\uFFFD") || /[\u0000-\u0008\u000E-\u001F]/.test(text)) return null;
  if (text.length > MAX_TOTAL_TEXT_CHARS) throw tooLong(name);
  return text.replace(/^\uFEFF/, "");
}

function officeSource(name: string, buf: Buffer): ImportSource {
  try {
    if (isXlsx(buf)) {
      const text = xlsxToText(buf);
      if (!text.trim()) throw new UnsupportedFileError(`«${name}»: il foglio Excel è vuoto.`);
      return { kind: "text", name, text };
    }
    if (isDocx(buf)) {
      const text = docxToText(buf);
      if (!text.trim()) throw new UnsupportedFileError(`«${name}»: il documento è vuoto.`);
      return { kind: "text", name, text };
    }
  } catch (error) {
    if (error instanceof UnsupportedFileError) throw error;
    throw new UnsupportedFileError(`«${name}»: file danneggiato o non leggibile.`);
  }
  throw new UnsupportedFileError(`«${name}»: archivio non supportato. Carica PDF, Excel (.xlsx), Word (.docx) o una foto.`);
}

/**
 * PDF con testo → testo (leggero e preciso); PDF scansionato → pagine come
 * immagini, solo se non sono troppe per una lettura.
 */
async function pdfSource(name: string, buf: Buffer): Promise<ImportSource> {
  const extracted = await pdfPlanText(new Uint8Array(buf), inflateNode).catch(() => null);
  if (extracted?.text) {
    if (extracted.text.length > MAX_TOTAL_TEXT_CHARS) throw tooLong(name);
    return { kind: "text", name, text: extracted.text };
  }
  if (extracted && extracted.pageCount > MAX_SCANNED_PAGES) {
    throw new UnsupportedFileError(
      `«${name}» è una scansione di ${extracted.pageCount} pagine: troppe da leggere in una volta. Carica solo le pagine di una settimana, o le foto delle pagine.`
    );
  }
  return { kind: "pdf", name, base64: buf.toString("base64") };
}

export async function toSource(name: string, buf: Buffer): Promise<ImportSource> {
  if (buf.length === 0) throw new UnsupportedFileError(`«${name}» è vuoto.`);
  if (isPdf(buf)) return pdfSource(name, buf);
  const mediaType = imageType(buf);
  if (mediaType) return { kind: "image", name, mediaType, base64: buf.toString("base64") };
  if (isZip(buf)) return officeSource(name, buf);
  if (isOle(buf)) {
    throw new UnsupportedFileError(`«${name}»: formato vecchio (.xls/.doc). Salvalo come .xlsx o .docx, o carica una foto.`);
  }
  const text = plainText(name, buf);
  if (text?.trim()) return { kind: "text", name, text };
  throw new UnsupportedFileError(`«${name}»: formato non supportato. Carica PDF, Excel, Word, CSV o una foto (JPG, PNG).`);
}

/** Nome sicuro da mostrare e salvare */
export const cleanFileName = (raw: string) =>
  raw.replace(/[\u0000-\u001F<>]/g, "").trim().slice(-120) || "file";

export const isTextOnly = (sources: ImportSource[]) => sources.every((s) => s.kind === "text");

export const sourcesText = (sources: ImportSource[]) =>
  sources.map((s) => (s.kind === "text" ? `## ${s.name}\n${s.text}` : "")).join("\n\n");
