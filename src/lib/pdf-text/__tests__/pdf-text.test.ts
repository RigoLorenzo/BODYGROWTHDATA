import { describe, expect, it } from "@jest/globals";
import { deflateSync } from "node:zlib";
import { extractPdfText } from "..";
import { inflateNode } from "../inflate-node";
import { parseToUnicode } from "../fonts";
import { cleanPlanText, pdfPlanText } from "@/lib/plan-import/pdf";

/** PDF minimo: oggetti numerati da 1, xref omessa (il lettore non la usa) */
function pdf(objects: (string | Buffer)[]): Buffer {
  const parts: Buffer[] = [Buffer.from("%PDF-1.7\n")];
  objects.forEach((body, i) => {
    parts.push(Buffer.from(`${i + 1} 0 obj\n`), typeof body === "string" ? Buffer.from(body, "latin1") : body, Buffer.from("\nendobj\n"));
  });
  parts.push(Buffer.from("trailer\n<< /Root 1 0 R >>\n%%EOF\n"));
  return Buffer.concat(parts);
}

const stream = (content: string | Buffer, compress = false) => {
  const raw = typeof content === "string" ? Buffer.from(content, "latin1") : content;
  const data = compress ? deflateSync(raw) : raw;
  return Buffer.concat([
    Buffer.from(`<< /Length ${data.length}${compress ? " /Filter /FlateDecode" : ""} >>\nstream\n`),
    data,
    Buffer.from("\nendstream"),
  ]);
};

const read = async (buf: Buffer) => extractPdfText(new Uint8Array(buf), inflateNode);

describe("extractPdfText", () => {
  it("font semplice, righe dall'alto in basso, colonne", async () => {
    const content = [
      "BT /F1 12 Tf 72 700 Td (Giorno A \\(petto\\)) Tj ET",
      "BT /F1 12 Tf 72 680 Td (Panca piana) Tj ET",
      "BT /F1 12 Tf 300 680 Td (4x8) Tj ET",
      "BT /F1 12 Tf 72 660 Td [(Cro) 20 (ci) -300 (ai cavi)] TJ ET",
    ].join("\n");
    const file = pdf([
      "<< /Type /Catalog /Pages 2 0 R >>",
      "<< /Type /Pages /Kids [3 0 R] /Count 1 /Resources << /Font << /F1 5 0 R >> >> >>",
      "<< /Type /Page /Parent 2 0 R /Contents 4 0 R >>",
      stream(content, true),
      "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    ]);
    const result = await read(file);
    expect(result.pageCount).toBe(1);
    expect(result.pages[0]).toBe("Giorno A (petto)\nPanca piana | 4x8\nCroci ai cavi");
  });

  it("font Type0 con ToUnicode compressa e coordinate capovolte (come Chrome)", async () => {
    const cmap = [
      "begincmap",
      "1 begincodespacerange <0000> <FFFF> endcodespacerange",
      "2 beginbfchar <0001> <0053> <0002> <00E0> endbfchar",
      "1 beginbfrange <0003> <0005> <0071> endbfrange",
      "endcmap",
    ].join("\n");
    // Prima riga in alto (y piccola dopo il capovolgimento), seconda sotto
    const content = [
      "1 0 0 -1 0 800 cm",
      "BT /F1 10 Tf 1 0 0 -1 50 100 Tm <000100030004> Tj ET",
      "BT /F1 10 Tf 1 0 0 -1 50 120 Tm <0002> Tj ET",
    ].join("\n");
    const file = pdf([
      "<< /Type /Catalog /Pages 2 0 R >>",
      "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
      "<< /Type /Page /Parent 2 0 R /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
      stream(content, true),
      "<< /Type /Font /Subtype /Type0 /ToUnicode 6 0 R /DescendantFonts [7 0 R] >>",
      stream(cmap, true),
      "<< /Type /Font /Subtype /CIDFontType2 /DW 500 /W [1 [600 500 500]] >>",
    ]);
    const result = await read(file);
    expect(result.pages[0]).toBe("Sqr\nà");
  });

  it("riconosce un PDF protetto", async () => {
    const file = Buffer.concat([pdf(["<< /Type /Catalog >>"]), Buffer.from("trailer << /Encrypt 9 0 R >>")]);
    expect((await read(file)).encrypted).toBe(true);
  });

  it("file non PDF o rotto: nessuna pagina, nessun errore", async () => {
    expect((await read(Buffer.from("%PDF-1.4 rotto"))).pageCount).toBe(0);
  });
});

describe("parseToUnicode", () => {
  it("bfrange con array e codici a un byte", () => {
    const { map, bytesPerCode } = parseToUnicode(
      "1 begincodespacerange <00> <FF> endcodespacerange 1 beginbfrange <41> <42> [<0061> <0062>] endbfrange"
    );
    expect(bytesPerCode).toBe(1);
    expect(map.get(0x41)).toBe("a");
    expect(map.get(0x42)).toBe("b");
  });
});

describe("pdfPlanText", () => {
  it("toglie link e pezzi di link andati a capo", () => {
    const raw = [
      "Squat | 3x12 | https://youtube.com/shorts/abc",
      "kp9ZX?is=JHQ",
      "hGYf9bnn",
      "Seated 90 Back Leg | 2x10 | https://youtube.com/shorts/",
      "Rotation | Rdi_oThpLaQ?is=_3daDP0",
      "snZcN2H1h",
      "Lift",
      "BB Shrug | 3x5",
    ].join("\n");
    expect(cleanPlanText(raw)).toBe("Squat | 3x12\nSeated 90 Back Leg | 2x10\nRotation\nLift\nBB Shrug | 3x5");
  });

  it("PDF misto (testo + pagina scansionata): si tiene il PDF", async () => {
    const intro = "BT /F1 12 Tf 72 700 Td (Introduzione al programma di allenamento per la stagione) Tj ET";
    const file = pdf([
      "<< /Type /Catalog /Pages 2 0 R >>",
      "<< /Type /Pages /Kids [3 0 R 4 0 R] /Count 2 /Resources << /Font << /F1 7 0 R >> >> >>",
      "<< /Type /Page /Parent 2 0 R /Contents 5 0 R >>",
      "<< /Type /Page /Parent 2 0 R /Contents 6 0 R >>",
      stream(intro),
      stream("q 500 0 0 700 0 0 cm /Im1 Do Q"),
      "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    ]);
    expect(await pdfPlanText(new Uint8Array(file), inflateNode)).toEqual({ pageCount: 2, text: null });
  });

  it("PDF senza testo (scansione): text null", async () => {
    const file = pdf([
      "<< /Type /Catalog /Pages 2 0 R >>",
      "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
      "<< /Type /Page /Parent 2 0 R /Contents 4 0 R >>",
      stream("q 500 0 0 700 0 0 cm /Im1 Do Q"),
    ]);
    expect(await pdfPlanText(new Uint8Array(file), inflateNode)).toEqual({ pageCount: 1, text: null });
  });
});
