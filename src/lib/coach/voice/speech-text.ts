/**
 * Dal testo del Coach (markdown, in streaming) alle frasi da leggere ad alta
 * voce. Funzioni pure: lato client, usate mentre la risposta arriva.
 */

/** Toglie la formattazione che a voce non ha senso (simboli, link, tabelle, codice) */
export function speakable(markdown: string): string {
  return markdown
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/`([^`]*)`/g, "$1")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/^\s*\|?\s*:?-{3,}.*$/gm, " ")
    .replace(/\|/g, ", ")
    .replace(/^\s{0,3}#{1,6}\s+/gm, "")
    .replace(/^\s*>\s?/gm, "")
    .replace(/^\s*(?:[-*+]|\d+[.)])\s+/gm, "")
    .replace(/(\*\*|__|\*|_|~~)(?=\S)([\s\S]*?\S)\1/g, "$2")
    .replace(/[*_#~]/g, "")
    .replace(/×/g, " per ")
    .replace(/→/g, ", ")
    .replace(/[ \t]+/g, " ")
    .replace(/\s*\n\s*/g, "\n")
    .trim();
}

/** Lunghezza minima di un pezzo: frasi troppo corte rendono la voce a scatti */
const MIN_CHUNK = 40;
/** Oltre questa lunghezza si spezza anche senza punto (a una virgola o a uno spazio) */
const MAX_CHUNK = 400;

/** Fine di frase: punto, ! o ? seguiti da spazio, oppure un a capo */
const SENTENCE_END = /[.!?…:;](?=\s)|\n/g;

/**
 * Prende il testo già detto (`spoken` caratteri del testo pulito) e restituisce
 * i nuovi pezzi completi da leggere. Con `final` legge anche l'ultimo pezzo.
 */
export function nextChunks(text: string, spoken: number, final: boolean): { chunks: string[]; spoken: number } {
  const chunks: string[] = [];
  let start = spoken;
  SENTENCE_END.lastIndex = start;
  for (let match = SENTENCE_END.exec(text); match; match = SENTENCE_END.exec(text)) {
    const end = match.index + match[0].length;
    if (end - start >= MIN_CHUNK) {
      push(chunks, text.slice(start, end));
      start = end;
    }
  }
  // Un paragrafo lunghissimo senza punti: si spezza a uno spazio
  while (text.length - start > MAX_CHUNK) {
    const slice = text.slice(start, start + MAX_CHUNK);
    const at = Math.max(slice.lastIndexOf(", "), slice.lastIndexOf(" "));
    const end = start + (at > MIN_CHUNK ? at + 1 : MAX_CHUNK);
    push(chunks, text.slice(start, end));
    start = end;
  }
  if (final && start < text.length) {
    push(chunks, text.slice(start));
    start = text.length;
  }
  return { chunks, spoken: start };
}

function push(chunks: string[], piece: string) {
  const clean = piece.replace(/\s+/g, " ").trim();
  if (/[\p{L}\p{N}]/u.test(clean)) chunks.push(clean);
}
