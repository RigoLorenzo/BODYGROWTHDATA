import { describe, expect, it } from "@jest/globals";
import { columnIndex, decodeXml, docxXmlToText, sheetToText, xlsxToText } from "../office";
import { toSource, UnsupportedFileError } from "../files";

/** Zip minimo ("stored", senza compressione) per i test */
function zip(entries: Record<string, string>): Buffer {
  const locals: Buffer[] = [];
  const centrals: Buffer[] = [];
  let offset = 0;
  for (const [name, content] of Object.entries(entries)) {
    const nameBuf = Buffer.from(name);
    const data = Buffer.from(content);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt32LE(data.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(nameBuf.length, 26);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt32LE(data.length, 20);
    central.writeUInt32LE(data.length, 24);
    central.writeUInt16LE(nameBuf.length, 28);
    central.writeUInt32LE(offset, 42);
    locals.push(local, nameBuf, data);
    centrals.push(central, nameBuf);
    offset += 30 + nameBuf.length + data.length;
  }
  const centralBuf = Buffer.concat(centrals);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(Object.keys(entries).length, 8);
  end.writeUInt16LE(Object.keys(entries).length, 10);
  end.writeUInt32LE(centralBuf.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, centralBuf, end]);
}

const workbook = zip({
  "xl/workbook.xml": '<workbook><sheets><sheet name="Giorno A &amp; B" sheetId="1" r:id="rId1"/></sheets></workbook>',
  "xl/_rels/workbook.xml.rels": '<Relationships><Relationship Id="rId1" Target="worksheets/sheet1.xml"/></Relationships>',
  "xl/sharedStrings.xml": "<sst><si><t>Esercizio</t></si><si><t>Serie</t></si><si><r><t>Panca </t></r><r><t>piana</t></r></si></sst>",
  "xl/worksheets/sheet1.xml":
    '<worksheet><sheetData><row r="1"><c r="A1" t="s"><v>0</v></c><c r="C1" t="s"><v>1</v></c></row>' +
    '<row r="2"><c r="A2" t="s"><v>2</v></c><c r="C2"><v>4</v></c><c r="D2" t="inlineStr"><is><t>rec 90&apos;&apos;</t></is></c></row></sheetData></worksheet>',
});

describe("xlsx", () => {
  it("colonne", () => {
    expect(columnIndex("A")).toBe(0);
    expect(columnIndex("C")).toBe(2);
    expect(columnIndex("AB")).toBe(27);
  });

  it("mantiene righe, colonne vuote e nomi dei fogli", () => {
    expect(xlsxToText(workbook)).toBe("## Foglio «Giorno A & B»\nEsercizio\t\tSerie\nPanca piana\t\t4\trec 90''");
  });

  it("riga vuota finale e celle senza valore", () => {
    expect(sheetToText('<row r="1"><c r="B1"/></row>', [])).toBe("");
  });

  it("riconosce il file dai byte, non dal nome", async () => {
    const source = await toSource("piano.pdf", workbook);
    expect(source.kind).toBe("text");
  });
});

describe("docx", () => {
  it("paragrafi e tabelle", () => {
    const xml =
      "<w:document><w:body><w:p><w:r><w:t>Giorno A</w:t></w:r></w:p>" +
      '<w:tbl><w:tr><w:tc><w:p><w:r><w:t xml:space="preserve">Squat</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>5x5</w:t></w:r></w:p></w:tc></w:tr></w:tbl></w:body></w:document>';
    expect(docxXmlToText(xml)).toBe("Giorno A\nSquat\n\t5x5");
  });

  it("entità", () => {
    expect(decodeXml("3&#215;10 &lt;RPE 8&gt; &#x2013;")).toBe("3×10 <RPE 8> –");
  });
});

describe("toSource", () => {
  it("PDF senza testo e immagini", async () => {
    expect((await toSource("a.pdf", Buffer.from("%PDF-1.7 …"))).kind).toBe("pdf");
    const png = await toSource("a.png", Buffer.from([0x89, 0x50, 0x4e, 0x47, 0, 0, 0, 0]));
    expect(png).toMatchObject({ kind: "image", mediaType: "image/png" });
  });

  it("CSV come testo", async () => {
    expect(await toSource("a.csv", Buffer.from("Esercizio;Serie\nSquat;5"))).toMatchObject({ kind: "text", text: "Esercizio;Serie\nSquat;5" });
  });

  it("testo troppo lungo: errore, mai tagliato", async () => {
    await expect(toSource("piano.pdf", Buffer.from("Squat 5x5\n".repeat(30_000)))).rejects.toThrow(/troppo lungo/);
  });

  it("rifiuta xls vecchi e file binari", async () => {
    await expect(toSource("a.xls", Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 1, 2]))).rejects.toThrow(/xlsx/);
    await expect(toSource("a.bin", Buffer.from([0, 1, 2, 3, 255, 254]))).rejects.toThrow(UnsupportedFileError);
    await expect(toSource("vuoto", Buffer.alloc(0))).rejects.toThrow(UnsupportedFileError);
  });
});
