import { describe, expect, it } from "@jest/globals";
import { safeNext, toQuery } from "../redirect-query";

describe("query dei reindirizzamenti", () => {
  it("conserva i parametri e applica le sostituzioni", () => {
    expect(toQuery({ periodo: "year", del: "2025-01-01" }, { tab: "corsa" })).toBe("?periodo=year&del=2025-01-01&tab=corsa");
    expect(toQuery({ tab: "volume", x: ["a", "b"] })).toBe("?tab=volume&x=a&x=b");
    expect(toQuery({})).toBe("");
  });
});

describe("safeNext", () => {
  it("accetta i percorsi interni, query compresa", () => {
    expect(safeNext("/invito/ABC")).toBe("/invito/ABC");
    expect(safeNext("/welcome?invito=ABC")).toBe("/welcome?invito=ABC");
  });

  it("rifiuta destinazioni esterne o malformate", () => {
    for (const bad of ["//evil.com", "/\\evil.com", "https://evil.com", "javascript:alert(1)", "", undefined, ["/a"], "/\nx"]) {
      expect(safeNext(bad)).toBe("/dashboard");
    }
  });
});
