import type { PdfDocument } from "./document";
import { decodeText, fontDecoder, type FontDecoder } from "./fonts";
import { isName, isOp, isString, Lexer, type PdfDict, type PdfValue } from "./lexer";

/**
 * Interpreta i content stream di una pagina e ricava frammenti di testo con
 * la loro posizione; poi li ricompone in righe, dall'alto verso il basso.
 */

type Matrix = [number, number, number, number, number, number];
const IDENTITY: Matrix = [1, 0, 0, 1, 0, 0];

const multiply = (m: Matrix, n: Matrix): Matrix => [
  m[0] * n[0] + m[1] * n[2],
  m[0] * n[1] + m[1] * n[3],
  m[2] * n[0] + m[3] * n[2],
  m[2] * n[1] + m[3] * n[3],
  m[4] * n[0] + m[5] * n[2] + n[4],
  m[4] * n[1] + m[5] * n[3] + n[5],
];

export interface Fragment {
  x: number;
  y: number;
  /** Fine del testo sulla riga (x), dalle larghezze del font */
  end: number;
  size: number;
  text: string;
}

const MAX_FORM_DEPTH = 3;

class PageReader {
  readonly fragments: Fragment[] = [];
  private ctm: Matrix = IDENTITY;
  private stack: Matrix[] = [];
  private tm: Matrix = IDENTITY;
  private tlm: Matrix = IDENTITY;
  private leading = 0;
  private font: FontDecoder | null = null;
  private fontSize = 0;
  /** Frammento a cui accodare il testo finché la posizione non cambia */
  private current: Fragment | null = null;
  private readonly fonts = new Map<PdfDict, FontDecoder>();

  constructor(private readonly doc: PdfDocument) {}

  async run(content: string, resources: PdfDict | null, depth = 0): Promise<void> {
    const lexer = new Lexer(content);
    const operands: PdfValue[] = [];
    while (!lexer.done) {
      const token = lexer.next();
      if (token === undefined) break;
      if (!isOp(token)) {
        operands.push(token);
        continue;
      }
      if (token.op === "ID") lexer.skipInlineImage();
      else await this.apply(token.op, operands, resources, depth);
      operands.length = 0;
    }
  }

  private moveTo(m: Matrix) {
    this.tlm = m;
    this.tm = m;
    this.current = null;
  }

  private nextLine() {
    this.moveTo(multiply([1, 0, 0, 1, 0, -this.leading], this.tlm));
  }

  private async apply(op: string, args: PdfValue[], resources: PdfDict | null, depth: number) {
    const num = (i: number) => (typeof args[i] === "number" ? (args[i] as number) : 0);
    switch (op) {
      case "q":
        this.stack.push(this.ctm);
        break;
      case "Q":
        this.ctm = this.stack.pop() ?? IDENTITY;
        this.current = null;
        break;
      case "cm":
        this.ctm = multiply([num(0), num(1), num(2), num(3), num(4), num(5)], this.ctm);
        this.current = null;
        break;
      case "BT":
        this.moveTo(IDENTITY);
        break;
      case "Tf":
        this.font = await this.loadFont(resources, args[0]);
        this.fontSize = num(1);
        break;
      case "TL":
        this.leading = num(0);
        break;
      case "Td":
        this.moveTo(multiply([1, 0, 0, 1, num(0), num(1)], this.tlm));
        break;
      case "TD":
        this.leading = -num(1);
        this.moveTo(multiply([1, 0, 0, 1, num(0), num(1)], this.tlm));
        break;
      case "Tm":
        this.moveTo([num(0), num(1), num(2), num(3), num(4), num(5)]);
        break;
      case "T*":
        this.nextLine();
        break;
      case "Tj":
        this.show(args[0]);
        break;
      case "'":
        this.nextLine();
        this.show(args[0]);
        break;
      case '"':
        this.nextLine();
        this.show(args[2]);
        break;
      case "TJ":
        this.showArray(args[0]);
        break;
      case "Do":
        await this.form(resources, args[0], depth);
        break;
    }
  }

  private async loadFont(resources: PdfDict | null, name: PdfValue | undefined): Promise<FontDecoder | null> {
    if (!isName(name)) return null;
    const font = this.doc.dict(this.doc.dict(resources?.get("Font"))?.get(name.name));
    if (!font) return null;
    let decoder = this.fonts.get(font);
    if (!decoder) {
      decoder = await fontDecoder(this.doc, font);
      this.fonts.set(font, decoder);
    }
    return decoder;
  }

  private showArray(items: PdfValue | undefined) {
    if (!Array.isArray(items)) return;
    for (const item of items) {
      if (isString(item)) this.show(item);
      else if (typeof item === "number") this.advance(-item);
    }
  }

  /** Sposta il punto di scrittura di "units" millesimi di em lungo la riga */
  private advance(units: number) {
    const dx = (units / 1000) * this.fontSize;
    this.tm = multiply([1, 0, 0, 1, dx, 0], this.tm);
    if (!this.current) return;
    const m = multiply(this.tm, this.ctm);
    // Spostamento grande verso destra: è uno spazio tra parole
    if (units > 180 && !this.current.text.endsWith(" ")) this.current.text += " ";
    this.current.end = m[4];
  }

  private show(value: PdfValue | undefined) {
    if (!isString(value)) return;
    const { text, width } = decodeText(this.font, value.bytes);
    if (!this.current) {
      const m = multiply(this.tm, this.ctm);
      const size = Math.abs(this.fontSize) * (Math.hypot(m[2], m[3]) || 1);
      this.current = { x: m[4], y: m[5], end: m[4], size, text: "" };
      this.fragments.push(this.current);
    }
    this.current.text += text;
    const dx = (width / 1000) * this.fontSize;
    this.tm = multiply([1, 0, 0, 1, dx, 0], this.tm);
    this.current.end = multiply(this.tm, this.ctm)[4];
  }

  private async form(resources: PdfDict | null, name: PdfValue | undefined, depth: number) {
    if (!isName(name) || depth >= MAX_FORM_DEPTH) return;
    const value = this.doc.dict(resources?.get("XObject"))?.get(name.name);
    const ref = this.doc.streamRef(value);
    if (ref === null) return;
    const dict = this.doc.streamDict(ref);
    const subtype = this.doc.get(dict, "Subtype");
    if (!isName(subtype) || subtype.name !== "Form") return;
    const content = await this.doc.streamText(ref);
    if (!content) return;

    const matrix = this.doc.get(dict, "Matrix");
    const saved = { ctm: this.ctm, tm: this.tm, tlm: this.tlm, font: this.font, size: this.fontSize };
    if (Array.isArray(matrix) && matrix.length === 6 && matrix.every((n) => typeof n === "number")) {
      this.ctm = multiply(matrix as Matrix, this.ctm);
    }
    this.current = null;
    await this.run(content, this.doc.dict(dict?.get("Resources")) ?? resources, depth + 1);
    this.ctm = saved.ctm;
    this.tm = saved.tm;
    this.tlm = saved.tlm;
    this.font = saved.font;
    this.fontSize = saved.size;
    this.current = null;
  }
}

/** Frammenti → righe: stessa altezza = stessa riga; colonne lontane separate da " | " */
export function layoutLines(fragments: Fragment[]): string[] {
  const sorted = fragments
    .filter((f) => f.text.trim())
    .sort((a, b) => b.y - a.y || a.x - b.x);
  const rows: Fragment[][] = [];
  for (const f of sorted) {
    const row = rows[rows.length - 1];
    const tolerance = Math.max(2, Math.min(f.size, row?.[0].size ?? f.size) * 0.5);
    if (row && Math.abs(row[0].y - f.y) <= tolerance) row.push(f);
    else rows.push([f]);
  }
  return rows.map((row) => {
    row.sort((a, b) => a.x - b.x);
    let line = "";
    let end = -Infinity;
    for (const f of row) {
      const gap = f.x - end;
      if (line && !/\s$/.test(line) && !/^\s/.test(f.text)) {
        line += gap > f.size * 0.8 ? " | " : gap > f.size * 0.15 ? " " : "";
      } else if (line && gap > f.size * 0.8) line += "| ";
      line += f.text;
      end = Math.max(end, f.end);
    }
    return line.replace(/\s+/g, " ").trim();
  });
}

export async function pageText(doc: PdfDocument, page: PdfDict, resources: PdfDict | null): Promise<string> {
  const raw = page.get("Contents");
  const contents = doc.streamRef(raw) === null ? doc.resolve(raw) : raw;
  const refs = (Array.isArray(contents) ? contents : [contents]).map((c) => doc.streamRef(c));
  const parts = await Promise.all(refs.map((ref) => (ref === null ? null : doc.streamText(ref))));
  const reader = new PageReader(doc);
  // I content stream di una pagina formano un unico flusso
  await reader.run(parts.filter((p): p is string => p !== null).join("\n"), resources);
  return layoutLines(reader.fragments).filter(Boolean).join("\n");
}
