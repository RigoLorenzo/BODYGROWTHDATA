import { describe, expect, it } from "@jest/globals";
import { clientEventSchema } from "../names";
import { localDay, shouldTrackOpen } from "../track";

describe("clientEventSchema", () => {
  it("accetta gli eventi del client con proprietà piatte", () => {
    const ok = clientEventSchema.safeParse({ name: "app_opened", props: { standalone: true, path: "/dashboard" } });
    expect(ok.success).toBe(true);
  });

  it("rifiuta gli eventi che registra solo il server", () => {
    expect(clientEventSchema.safeParse({ name: "session_completed" }).success).toBe(false);
  });

  it("rifiuta oggetti annidati e testi lunghi", () => {
    expect(clientEventSchema.safeParse({ name: "app_opened", props: { a: { b: 1 } } }).success).toBe(false);
    expect(clientEventSchema.safeParse({ name: "app_opened", props: { a: "x".repeat(61) } }).success).toBe(false);
  });
});

describe("apertura giornaliera", () => {
  it("usa il giorno locale", () => {
    expect(localDay(new Date(2026, 11, 7, 23, 30))).toBe("2026-12-07");
  });

  it("registra una sola apertura al giorno", () => {
    expect(shouldTrackOpen(null, "2026-12-17")).toBe(true);
    expect(shouldTrackOpen("2026-12-16", "2026-12-17")).toBe(true);
    expect(shouldTrackOpen("2026-12-17", "2026-12-17")).toBe(false);
  });
});
