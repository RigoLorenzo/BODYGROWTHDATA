/**
 * Lettore della sintassi PDF (oggetti e content stream). Lavora su stringhe
 * "latin1": un carattere per byte, così le posizioni coincidono con i byte.
 */

export type PdfValue =
  | number
  | boolean
  | null
  | PdfName
  | PdfString
  | PdfRef
  | PdfOp
  | PdfValue[]
  | PdfDict;

export interface PdfName {
  name: string;
}
export interface PdfString {
  bytes: string;
}
export interface PdfRef {
  ref: number;
}
export interface PdfOp {
  op: string;
}
export type PdfDict = Map<string, PdfValue>;

const WHITESPACE = new Set([0x00, 0x09, 0x0a, 0x0c, 0x0d, 0x20]);
const DELIMITERS = new Set("()<>[]{}/%".split("").map((c) => c.charCodeAt(0)));

export const isName = (v: PdfValue | undefined): v is PdfName => typeof v === "object" && v !== null && "name" in v;
export const isString = (v: PdfValue | undefined): v is PdfString => typeof v === "object" && v !== null && "bytes" in v;
export const isRef = (v: PdfValue | undefined): v is PdfRef => typeof v === "object" && v !== null && "ref" in v;
export const isOp = (v: PdfValue | undefined): v is PdfOp => typeof v === "object" && v !== null && "op" in v;
export const isDict = (v: PdfValue | undefined): v is PdfDict => v instanceof Map;

/** Byte → stringa latin1, a blocchi per non superare il limite di argomenti */
export function latin1(bytes: Uint8Array): string {
  const CHUNK = 8192;
  let out = "";
  for (let i = 0; i < bytes.length; i += CHUNK) {
    out += String.fromCharCode(...bytes.subarray(i, i + CHUNK));
  }
  return out;
}

const ESCAPES: Record<string, string> = { n: "\n", r: "\r", t: "\t", b: "\b", f: "\f" };

export class Lexer {
  pos: number;

  constructor(
    readonly s: string,
    start = 0,
    readonly end = s.length
  ) {
    this.pos = start;
  }

  private code(at = this.pos) {
    return this.s.charCodeAt(at);
  }

  skipSpace() {
    while (this.pos < this.end) {
      const c = this.code();
      if (WHITESPACE.has(c)) this.pos++;
      else if (c === 0x25) {
        while (this.pos < this.end && this.code() !== 0x0a && this.code() !== 0x0d) this.pos++;
      } else break;
    }
  }

  get done() {
    this.skipSpace();
    return this.pos >= this.end;
  }

  /** Valore successivo; i riferimenti "n g R" diventano PdfRef */
  next(): PdfValue | undefined {
    const value = this.token();
    if (typeof value !== "number" || !Number.isInteger(value)) return value;
    const save = this.pos;
    const gen = this.token();
    if (typeof gen === "number" && Number.isInteger(gen)) {
      const r = this.token();
      if (isOp(r) && r.op === "R") return { ref: value };
    }
    this.pos = save;
    return value;
  }

  private token(): PdfValue | undefined {
    this.skipSpace();
    if (this.pos >= this.end) return undefined;
    const ch = this.s[this.pos];
    if (ch === "/") return this.name();
    if (ch === "(") return this.literal();
    if (ch === "<") {
      if (this.s[this.pos + 1] === "<") {
        this.pos += 2;
        return this.dict();
      }
      return this.hex();
    }
    if (ch === "[") {
      this.pos++;
      return this.array();
    }
    if (ch === "]" || ch === ">" || ch === "}" || ch === ")") {
      this.pos += ch === ">" && this.s[this.pos + 1] === ">" ? 2 : 1;
      return { op: ch === ">" ? ">>" : ch };
    }
    if (ch === "{") {
      this.pos++;
      return { op: "{" };
    }
    return this.word();
  }

  private name(): PdfName {
    const start = ++this.pos;
    while (this.pos < this.end && !WHITESPACE.has(this.code()) && !DELIMITERS.has(this.code())) this.pos++;
    const raw = this.s.slice(start, this.pos);
    return { name: raw.replace(/#([0-9a-fA-F]{2})/g, (_, h: string) => String.fromCharCode(parseInt(h, 16))) };
  }

  private word(): PdfValue {
    const start = this.pos;
    while (this.pos < this.end && !WHITESPACE.has(this.code()) && !DELIMITERS.has(this.code())) this.pos++;
    if (this.pos === start) this.pos++;
    const raw = this.s.slice(start, this.pos);
    if (/^[+-]?(\d+\.?\d*|\.\d+)$/.test(raw)) return Number(raw);
    if (raw === "true") return true;
    if (raw === "false") return false;
    if (raw === "null") return null;
    return { op: raw };
  }

  private literal(): PdfString {
    this.pos++;
    let depth = 1;
    let out = "";
    while (this.pos < this.end) {
      const ch = this.s[this.pos++];
      if (ch === "\\") {
        const nx = this.s[this.pos++];
        if (nx in ESCAPES) out += ESCAPES[nx];
        else if (nx >= "0" && nx <= "7") {
          let oct = nx;
          while (oct.length < 3 && this.s[this.pos] >= "0" && this.s[this.pos] <= "7") oct += this.s[this.pos++];
          out += String.fromCharCode(parseInt(oct, 8) & 0xff);
        } else if (nx === "\r") {
          if (this.s[this.pos] === "\n") this.pos++;
        } else if (nx !== "\n") out += nx;
      } else if (ch === "(") {
        depth++;
        out += ch;
      } else if (ch === ")") {
        if (--depth === 0) break;
        out += ch;
      } else out += ch;
    }
    return { bytes: out };
  }

  private hex(): PdfString {
    const close = this.s.indexOf(">", this.pos);
    const stop = close === -1 ? this.end : close;
    let digits = this.s.slice(this.pos + 1, stop).replace(/[^0-9a-fA-F]/g, "");
    this.pos = stop + 1;
    if (digits.length % 2) digits += "0";
    let out = "";
    for (let i = 0; i < digits.length; i += 2) out += String.fromCharCode(parseInt(digits.slice(i, i + 2), 16));
    return { bytes: out };
  }

  private array(): PdfValue[] {
    const items: PdfValue[] = [];
    while (this.pos < this.end) {
      const v = this.next();
      if (v === undefined || (isOp(v) && v.op === "]")) break;
      items.push(v);
    }
    return items;
  }

  private dict(): PdfDict {
    const dict: PdfDict = new Map();
    while (this.pos < this.end) {
      const key = this.next();
      if (key === undefined || (isOp(key) && key.op === ">>")) break;
      if (!isName(key)) continue;
      const value = this.next();
      if (value === undefined) break;
      if (isOp(value) && value.op === ">>") break;
      dict.set(key.name, value);
    }
    return dict;
  }

  /** Salta i dati binari di un'immagine inline (dopo l'operatore ID) */
  skipInlineImage() {
    const match = /\sEI(?=[\s]|$)/g;
    match.lastIndex = this.pos;
    const found = match.exec(this.s);
    this.pos = found ? found.index + found[0].length : this.end;
  }
}
