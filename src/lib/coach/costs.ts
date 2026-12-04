/**
 * Costo stimato delle risposte del Coach dai token registrati in
 * CoachMessage.usage, con i prezzi del modello che ha risposto (dollari per
 * milione di token). I messaggi salvati senza modello sono di Sonnet 5.5,
 * usato fino a dicembre 2026.
 */
interface Prices {
  input: number;
  output: number;
  cacheRead: number;
  cacheWrite: number;
}

const SONNET: Prices = { input: 2, output: 10, cacheRead: 0.1, cacheWrite: 2.5 };
const OPUS: Prices = { input: 4, output: 20, cacheRead: 0.2, cacheWrite: 5 };
/** Haiku 5.5 fino a 100k token di prompt; oltre, il listino lungo */
const HAIKU: Prices = { input: 0.1, output: 0.5, cacheRead: 0.01, cacheWrite: 0.125 };
const HAIKU_LONG: Prices = { input: 0.5, output: 2.5, cacheRead: 0.05, cacheWrite: 0.625 };
const HAIKU_LONG_PROMPT = 100_000;

interface UsageLike {
  input_tokens?: number | null;
  output_tokens?: number | null;
  cache_read_input_tokens?: number | null;
  cache_creation_input_tokens?: number | null;
  model?: unknown;
}

const tokens = (value: unknown) => (typeof value === "number" && Number.isFinite(value) && value > 0 ? value : 0);

function pricesFor(model: unknown, promptTokens: number): Prices {
  const id = typeof model === "string" ? model : "";
  if (id.includes("haiku")) return promptTokens > HAIKU_LONG_PROMPT ? HAIKU_LONG : HAIKU;
  if (id.includes("opus")) return OPUS;
  return SONNET;
}

export function estimateCostUsd(usage: unknown): number {
  if (!usage || typeof usage !== "object") return 0;
  const u = usage as UsageLike;
  const input = tokens(u.input_tokens);
  const cacheRead = tokens(u.cache_read_input_tokens);
  const cacheWrite = tokens(u.cache_creation_input_tokens);
  const p = pricesFor(u.model, input + cacheRead + cacheWrite);
  return (input * p.input + tokens(u.output_tokens) * p.output + cacheRead * p.cacheRead + cacheWrite * p.cacheWrite) / 1_000_000;
}

export const roundCost = (usd: number) => Math.round(usd * 100) / 100;
