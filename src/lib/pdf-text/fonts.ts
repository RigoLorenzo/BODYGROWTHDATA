import type { PdfDocument } from "./document";
import { isName, type PdfDict, type PdfValue } from "./lexer";

/**
 * Da codici dei caratteri a testo: la mappa ToUnicode del font se c'è,
 * altrimenti (font semplici) i byte come latin1.
 */

export interface FontDecoder {
  bytesPerCode: 1 | 2;
  map: Map<number, string> | null;
  /** Larghezze in millesimi di em, per codice */
  widths: Map<number, number>;
  defaultWidth: number;
}

export interface Decoded {
  text: string;
  /** Avanzamento in millesimi di em */
  width: number;
}

const utf16be = (hex: string) => {
  let out = "";
  for (let i = 0; i + 3 < hex.length + 1; i += 4) {
    const unit = parseInt(hex.slice(i, i + 4).padEnd(4, "0"), 16);
    if (!Number.isNaN(unit)) out += String.fromCharCode(unit);
  }
  return out;
};

/** Legge bfchar e bfrange di una CMap ToUnicode */
export function parseToUnicode(cmap: string): { map: Map<number, string>; bytesPerCode: 1 | 2 } {
  const map = new Map<number, string>();
  const space = /begincodespacerange\s*<([0-9a-fA-F]+)>/.exec(cmap);
  const bytesPerCode = space && space[1].length <= 2 ? 1 : 2;

  for (const block of cmap.matchAll(/beginbfchar([\s\S]*?)endbfchar/g)) {
    for (const m of block[1].matchAll(/<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]*)>/g)) {
      map.set(parseInt(m[1], 16), utf16be(m[2]));
    }
  }
  for (const block of cmap.matchAll(/beginbfrange([\s\S]*?)endbfrange/g)) {
    for (const m of block[1].matchAll(/<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>\s*(<[0-9a-fA-F]*>|\[[^\]]*\])/g)) {
      const lo = parseInt(m[1], 16);
      const hi = Math.min(parseInt(m[2], 16), lo + 0xffff);
      if (m[3].startsWith("[")) {
        const items = [...m[3].matchAll(/<([0-9a-fA-F]*)>/g)].map((x) => utf16be(x[1]));
        items.forEach((text, i) => lo + i <= hi && map.set(lo + i, text));
      } else {
        const base = m[3].slice(1, -1);
        const prefix = base.slice(0, -4);
        const last = parseInt(base.slice(-4) || "0", 16);
        for (let code = lo; code <= hi; code++) map.set(code, utf16be(prefix) + String.fromCharCode(last + code - lo));
      }
    }
  }
  return { map, bytesPerCode };
}

const nums = (v: PdfValue | undefined): number[] => (Array.isArray(v) ? v.filter((n): n is number => typeof n === "number") : []);

/** Font semplici: /FirstChar + /Widths */
function simpleWidths(doc: PdfDocument, font: PdfDict | null) {
  const widths = new Map<number, number>();
  const first = doc.get(font, "FirstChar");
  nums(doc.resolve(font?.get("Widths"))).forEach((w, i) => widths.set((typeof first === "number" ? first : 0) + i, w));
  return { widths, defaultWidth: 500 };
}

/** Font composti: /W del font discendente, nelle forme "c [w1 w2…]" e "c1 c2 w" */
function compositeWidths(doc: PdfDocument, font: PdfDict | null) {
  const widths = new Map<number, number>();
  const descendants = doc.resolve(font?.get("DescendantFonts"));
  const cid = doc.dict(Array.isArray(descendants) ? descendants[0] : undefined);
  const dw = doc.get(cid, "DW");
  const w = doc.resolve(cid?.get("W"));
  const items = Array.isArray(w) ? w.map((x) => doc.resolve(x)) : [];
  for (let i = 0; i < items.length; ) {
    const start = items[i];
    const next = items[i + 1];
    if (typeof start !== "number") break;
    if (Array.isArray(next)) {
      nums(next).forEach((width, j) => widths.set(start + j, width));
      i += 2;
    } else if (typeof next === "number" && typeof items[i + 2] === "number") {
      for (let c = start; c <= Math.min(next, start + 0xffff); c++) widths.set(c, items[i + 2] as number);
      i += 3;
    } else break;
  }
  return { widths, defaultWidth: typeof dw === "number" ? dw : 1000 };
}

export async function fontDecoder(doc: PdfDocument, font: PdfDict | null): Promise<FontDecoder> {
  const subtype = doc.get(font, "Subtype");
  const composite = isName(subtype) && subtype.name === "Type0";
  const metrics = composite ? compositeWidths(doc, font) : simpleWidths(doc, font);
  const ref = doc.streamRef(font?.get("ToUnicode"));
  const cmap = ref === null ? null : await doc.streamText(ref);
  if (cmap) {
    const parsed = parseToUnicode(cmap);
    return { ...metrics, map: parsed.map, bytesPerCode: composite ? 2 : parsed.bytesPerCode };
  }
  return { ...metrics, map: null, bytesPerCode: composite ? 2 : 1 };
}

export function decodeText(decoder: FontDecoder | null, bytes: string): Decoded {
  if (!decoder) return { text: bytes, width: bytes.length * 500 };
  const { map, bytesPerCode, widths, defaultWidth } = decoder;
  let text = "";
  let width = 0;
  for (let i = 0; i + bytesPerCode <= bytes.length; i += bytesPerCode) {
    const code = bytesPerCode === 1 ? bytes.charCodeAt(i) : (bytes.charCodeAt(i) << 8) | bytes.charCodeAt(i + 1);
    width += widths.get(code) ?? defaultWidth;
    if (map) text += map.get(code) ?? "";
    else if (bytesPerCode === 1) text += bytes[i];
  }
  return { text, width };
}
