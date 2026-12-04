import type Anthropic from "@anthropic-ai/sdk";

/** Fonti affidabili per le domande di approfondimento */
const WEB_DOMAINS = [
  "pubmed.ncbi.nlm.nih.gov",
  "pmc.ncbi.nlm.nih.gov",
  "strongerbyscience.com",
  "nsca.com",
  "acsm.org",
  "bjsm.bmj.com",
];

/** Haiku ha la ricerca web di base; Sonnet e Opus quella con filtro dei risultati */
export function webSearchTool(model: string): Anthropic.Beta.BetaToolUnion {
  const type = model.includes("haiku") ? "web_search_20250305" : "web_search_20260209";
  return { type, name: "web_search", max_uses: 3, allowed_domains: WEB_DOMAINS };
}
