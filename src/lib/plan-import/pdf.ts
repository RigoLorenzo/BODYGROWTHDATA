import { extractPdfText, type Inflate } from "@/lib/pdf-text";

/**
 * PDF → testo per la lettura del piano. Si usa nel browser (prima del
 * caricamento: niente limite dei 4 MB) e sul server (PDF arrivati interi).
 * Al modello va il testo, non le pagine come immagini: un PDF di 60 pagine
 * diventa ~20k token invece di superare il contesto.
 */

/** Oltre questo numero di pagine un PDF senza testo (scansione) non si legge in una volta */
export const MAX_SCANNED_PAGES = 30;
/** Pagine quasi vuote ammesse (copertina, pagina finale): il 10%, nessuna nei PDF brevi */
const EMPTY_PAGE_SHARE = 0.1;
const MIN_PAGE_LETTERS = 15;

export interface PdfPlanText {
  pageCount: number;
  /** null: il PDF non ha testo utilizzabile (scansione o protetto) */
  text: string | null;
}

/** Link (es. video YouTube) e i loro pezzi andati a capo: al modello non servono */
const URL_RE = /\bhttps?:\/\/\S+/g;
const URL_TAIL_RE = /^\S*[?&](si|is|v|t)=\S*$/;

/** Pezzo di link senza senso (es. "hGYf9bnn", "3_EE7Hhp"): niente spazi, con cifre, simboli o maiuscole in mezzo */
const looksLikeLinkPiece = (cell: string) =>
  cell.length >= 5 &&
  /^[A-Za-z0-9_\-?=&.]+$/.test(cell) &&
  !/^\d+x\d+/i.test(cell) &&
  (/[0-9_\-?=]/.test(cell) || /[a-z][A-Z]/.test(cell));

const CONTROL_RE = /[\u0000-\u0008\u000B-\u001F\uFFFD]/g;

export function cleanPlanText(raw: string): string {
  let inLink = false;
  const lines: string[] = [];
  for (const line of raw.split("\n")) {
    const cells = line.split(" | ").map((cell) => cell.trim());
    const kept = cells.filter((cell, i) => {
      if (!cell || URL_TAIL_RE.test(cell)) return false;
      // Le righe dopo un link possono contenerne il resto, nell'ultima colonna
      return !(inLink && i === cells.length - 1 && looksLikeLinkPiece(cell));
    });
    const hadLink = line.search(URL_RE) !== -1 || cells.some((cell) => URL_TAIL_RE.test(cell));
    inLink = hadLink || (inLink && kept.length < cells.length);
    const text = kept
      .map((cell) => cell.replace(URL_RE, "").trim())
      .filter(Boolean)
      .join(" | ")
      .replace(CONTROL_RE, "")
      .trim();
    if (text && text !== "|") lines.push(text);
  }
  return lines.join("\n");
}

const letters = (text: string) => (text.match(/\p{L}/gu) ?? []).length;

/**
 * Il testo basta solo se copre (quasi) ogni pagina: in un PDF misto, una
 * pagina scansionata senza testo andrebbe persa, quindi si tiene il PDF.
 * Il testo non si taglia mai: se è troppo lungo lo dice chi lo riceve.
 */
export async function pdfPlanText(bytes: Uint8Array, inflate: Inflate): Promise<PdfPlanText> {
  const pdf = await extractPdfText(bytes, inflate);
  if (pdf.encrypted || pdf.pageCount === 0) return { pageCount: pdf.pageCount, text: null };
  const pages = pdf.pages.map(cleanPlanText);
  const empty = pages.filter((page) => letters(page) < MIN_PAGE_LETTERS).length;
  const usable = empty <= Math.floor(pdf.pageCount * EMPTY_PAGE_SHARE) && letters(pages.join("")) >= 30;
  return { pageCount: pdf.pageCount, text: usable ? cleanPlanText(pdf.pages.join("\n")) : null };
}
