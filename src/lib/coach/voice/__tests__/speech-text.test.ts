import { describe, expect, it } from "@jest/globals";
import { billableSeconds } from "../config";
import { nextChunks, speakable } from "../speech-text";

describe("speakable", () => {
  it("toglie la formattazione markdown", () => {
    const text = "## Piano\n\n- **Panca** 4×6 a *85 kg*\n- [Vedi](https://x.y) i `dettagli`\n\n| a | b |\n|---|---|\n| 1 | 2 |";
    const out = speakable(text);
    expect(out).not.toMatch(/[*#`[\]]/);
    expect(out).toContain("Panca 4 per 6 a 85 kg");
    expect(out).toContain("Vedi i dettagli");
    expect(out).not.toContain("---");
  });
});

describe("nextChunks", () => {
  it("legge solo le frasi complete mentre il testo arriva", () => {
    const partial = "Ottimo lavoro questa settimana, hai fatto tre sedute. Domani riposo e poi";
    const first = nextChunks(partial, 0, false);
    expect(first.chunks).toEqual(["Ottimo lavoro questa settimana, hai fatto tre sedute."]);
    const full = partial + " corsa facile di 40 minuti.";
    const second = nextChunks(full, first.spoken, true);
    expect(second.chunks).toEqual(["Domani riposo e poi corsa facile di 40 minuti."]);
    expect(second.spoken).toBe(full.length);
  });

  it("unisce frasi corte e spezza i paragrafi lunghi", () => {
    expect(nextChunks("Sì. Va bene. Allora facciamo così, partiamo da lunedì. ", 0, false).chunks).toEqual([
      "Sì. Va bene. Allora facciamo così, partiamo da lunedì.",
    ]);
    const long = "parola ".repeat(120);
    const { chunks } = nextChunks(long, 0, false);
    expect(chunks.length).toBeGreaterThan(0);
    expect(chunks.every((c) => c.length <= 400)).toBe(true);
  });

  it("ignora pezzi senza lettere", () => {
    expect(nextChunks("— ", 0, true).chunks).toEqual([]);
  });
});

describe("billableSeconds", () => {
  it("non si fida della durata dichiarata più bassa dei byte", () => {
    expect(billableSeconds(1, 80_000)).toBe(10);
    expect(billableSeconds(30, 8_000)).toBe(30);
    expect(billableSeconds(null, 0)).toBe(1);
  });

  it("rifiuta gli audio troppo lunghi invece di contarne una parte", () => {
    expect(billableSeconds(1200, 100_000)).toBeNull();
    expect(billableSeconds(null, 8_000 * 200)).toBeNull();
    expect(billableSeconds(90, 1_400_000)).toBe(175);
  });
});
