import { isDict, isName, isRef, Lexer, latin1, type PdfDict, type PdfValue } from "./lexer";

/**
 * Oggetti di un PDF: trovati scorrendo il file (non serve la tabella xref,
 * spesso rotta nei PDF modificati), più quelli dentro gli object stream.
 */

export type Inflate = (data: Uint8Array) => Promise<Uint8Array | null>;

interface Entry {
  value: PdfValue;
  /** Posizione dei dati dello stream nel file, se l'oggetto è uno stream */
  stream?: { start: number; end: number };
}

const OBJ_RE = /(\d+)\s+(\d+)\s+obj\b/g;

export class PdfDocument {
  private readonly objects = new Map<number, Entry>();
  private readonly cache = new Map<number, Promise<string | null>>();
  readonly encrypted: boolean;

  private constructor(
    private readonly bytes: Uint8Array,
    private readonly src: string,
    private readonly inflate: Inflate
  ) {
    this.encrypted = /\/Encrypt\s/.test(src.slice(-4096)) || /\/Encrypt\s+\d+\s+\d+\s+R/.test(src);
  }

  static async open(bytes: Uint8Array, inflate: Inflate): Promise<PdfDocument> {
    const doc = new PdfDocument(bytes, latin1(bytes), inflate);
    doc.scanObjects();
    await doc.loadObjectStreams();
    return doc;
  }

  private scanObjects() {
    OBJ_RE.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = OBJ_RE.exec(this.src))) {
      const lexer = new Lexer(this.src, match.index + match[0].length);
      const value = lexer.next();
      if (value === undefined) break;
      const entry: Entry = { value };
      let resume = lexer.pos;
      if (isDict(value)) {
        const stream = this.streamBounds(value, lexer.pos);
        if (stream) {
          entry.stream = stream;
          resume = stream.end;
        }
      }
      // Le versioni successive (salvataggi incrementali) sostituiscono le precedenti
      this.objects.set(Number(match[1]), entry);
      OBJ_RE.lastIndex = Math.max(resume, OBJ_RE.lastIndex);
    }
  }

  private streamBounds(dict: PdfDict, after: number) {
    const head = /^\s*stream(\r\n|\n|\r)/.exec(this.src.slice(after, after + 16));
    if (!head) return null;
    const start = after + head[0].length;
    const length = dict.get("Length");
    if (typeof length === "number" && this.src.startsWith("endstream", this.skipEol(start + length))) {
      return { start, end: start + length };
    }
    const stop = this.src.indexOf("endstream", start);
    if (stop === -1) return null;
    let end = stop;
    if (this.src[end - 1] === "\n") end--;
    if (this.src[end - 1] === "\r") end--;
    return { start, end };
  }

  private skipEol(at: number) {
    while (at < this.src.length && /\s/.test(this.src[at])) at++;
    return at;
  }

  private async loadObjectStreams() {
    for (const [num, entry] of [...this.objects]) {
      if (!isDict(entry.value) || this.typeOf(entry.value) !== "ObjStm") continue;
      const text = await this.streamText(num);
      if (!text) continue;
      const count = this.number(entry.value.get("N"));
      const first = this.number(entry.value.get("First"));
      const header = new Lexer(text, 0, first);
      const pairs: number[] = [];
      for (let i = 0; i < count * 2; i++) {
        const v = header.next();
        if (typeof v !== "number") break;
        pairs.push(v);
      }
      for (let i = 0; i + 1 < pairs.length; i += 2) {
        if (this.objects.has(pairs[i])) continue;
        const value = new Lexer(text, first + pairs[i + 1]).next();
        if (value !== undefined) this.objects.set(pairs[i], { value });
      }
    }
  }

  private number(v: PdfValue | undefined): number {
    const resolved = this.resolve(v);
    return typeof resolved === "number" ? resolved : 0;
  }

  /** Segue i riferimenti indiretti (con un limite contro i cicli) */
  resolve(v: PdfValue | undefined): PdfValue | undefined {
    let current = v;
    for (let i = 0; i < 8 && isRef(current); i++) current = this.objects.get(current.ref)?.value;
    return isRef(current) ? undefined : current;
  }

  dict(v: PdfValue | undefined): PdfDict | null {
    const resolved = this.resolve(v);
    return isDict(resolved) ? resolved : null;
  }

  get(dict: PdfDict | null, key: string): PdfValue | undefined {
    return this.resolve(dict?.get(key));
  }

  /** Oggetto catalogo: dal trailer o, se manca, il primo /Type /Catalog */
  catalog(): PdfDict | null {
    const root = /\/Root\s+(\d+)\s+\d+\s+R/g;
    let match: RegExpExecArray | null;
    let last: number | null = null;
    while ((match = root.exec(this.src))) last = Number(match[1]);
    if (last !== null) {
      const dict = this.dict({ ref: last });
      if (dict) return dict;
    }
    for (const entry of this.objects.values()) {
      if (isDict(entry.value) && this.typeOf(entry.value) === "Catalog") return entry.value;
    }
    return null;
  }

  typeOf(dict: PdfDict | null): string | null {
    const type = this.get(dict, "Type");
    return isName(type) ? type.name : null;
  }

  /** Testo (latin1) dello stream di un oggetto, decompresso; null se non leggibile */
  streamText(ref: number): Promise<string | null> {
    let pending = this.cache.get(ref);
    if (!pending) {
      pending = this.decode(ref);
      this.cache.set(ref, pending);
    }
    return pending;
  }

  /** Riferimento → numero di oggetto, se il valore è un riferimento a uno stream */
  streamRef(v: PdfValue | undefined): number | null {
    return isRef(v) && this.objects.get(v.ref)?.stream ? v.ref : null;
  }

  streamDict(ref: number): PdfDict | null {
    const value = this.objects.get(ref)?.value;
    return isDict(value) ? value : null;
  }

  private async decode(ref: number): Promise<string | null> {
    const entry = this.objects.get(ref);
    if (!entry?.stream || !isDict(entry.value)) return null;
    const raw = this.bytes.subarray(entry.stream.start, entry.stream.end);
    const filter = this.get(entry.value, "Filter");
    const filters = (Array.isArray(filter) ? filter : filter === undefined ? [] : [filter]).map((f) =>
      isName(f) ? f.name : ""
    );
    if (filters.length === 0) return latin1(raw);
    if (filters.length > 1 || (filters[0] !== "FlateDecode" && filters[0] !== "Fl")) return null;
    const out = await this.inflate(raw);
    return out ? latin1(out) : null;
  }
}
