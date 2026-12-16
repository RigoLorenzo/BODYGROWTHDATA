import { describe, expect, it } from "@jest/globals";
import { coachingGuide, GUIDE_TOPICS } from "../knowledge";
import { guideSchema } from "../tools/schemas";
import { webSearchTool } from "../tools/web-search";

describe("guide del Coach", () => {
  it("ogni tema ha una guida con titolo e contenuto", () => {
    for (const topic of GUIDE_TOPICS) {
      const { title, guide } = coachingGuide(topic);
      expect(title.length).toBeGreaterThan(5);
      expect(guide.length).toBeGreaterThan(500);
    }
    expect(coachingGuide("hyrox").guide).toContain("Wall balls");
    // Non solo palestra e corsa: anche bici, nuoto e camminata
    expect(coachingGuide("endurance").guide).toMatch(/Bici[\s\S]*Nuoto[\s\S]*Camminata/);
  });

  it("lo strumento accetta solo i temi delle guide", () => {
    expect(guideSchema.safeParse({ topic: "ibrido" }).success).toBe(true);
    expect(guideSchema.safeParse({ topic: "yoga" }).success).toBe(false);
    expect(guideSchema.safeParse({ topic: "corsa", extra: 1 }).success).toBe(false);
  });
});

describe("ricerca web", () => {
  it("versione di base con Haiku, con filtro dei risultati con Sonnet e Opus", () => {
    expect(webSearchTool("claude-haiku-5-5")).toMatchObject({ type: "web_search_20250305" });
    expect(webSearchTool("claude-sonnet-5-5")).toMatchObject({ type: "web_search_20260209" });
  });
});
