import Anthropic from "@anthropic-ai/sdk";

/**
 * Configurazione del modello del Coach. La chiave è solo lato server
 * (ANTHROPIC_API_KEY su Vercel); il client si crea alla prima richiesta.
 */

/**
 * Haiku 5.5: usa bene i tool e scrive in italiano a 0,10 $ / 0,50 $ per
 * milione di token (20 volte meno di Sonnet). Si può cambiare senza toccare
 * il codice con COACH_MODEL su Vercel, se una risposta dovesse peggiorare.
 */
export const DEFAULT_MODEL = "claude-haiku-5-5";
export const COACH_MODEL = process.env.COACH_MODEL?.trim() || DEFAULT_MODEL;

type Effort = "low" | "medium" | "high" | "xhigh" | "max";
const EFFORTS: readonly Effort[] = ["low", "medium", "high", "xhigh", "max"];

/** "medium": il default di Haiku 5.5, il punto giusto per un agente con più tool */
export function coachEffort(): Effort {
  const value = process.env.COACH_EFFORT as Effort | undefined;
  return value && EFFORTS.includes(value) ? value : "medium";
}

/**
 * mid-conversation-system-clear-at: il contesto di ogni turno (data, piano
 * attivo) resta nella conversazione ma il modello lo vede solo in quel turno.
 */
export const COACH_BETAS = ["mid-conversation-system-clear-at-2026-08-21"];

/**
 * Modello di riserva se un controllo di sicurezza rifiuta per errore. Haiku
 * non ce l'ha (il rifiuto si gestisce nell'app): si attiva solo se con
 * COACH_MODEL / PLAN_IMPORT_MODEL si torna a Sonnet o Opus.
 */
export function refusalFallback(model: string): { betas: string[]; fallbacks?: "default" } {
  return model.includes("haiku") ? { betas: [] } : { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" };
}

/** Massimo di token per risposta e di passaggi (tool) per turno */
export const MAX_OUTPUT_TOKENS = 32_000;
export const MAX_TOOL_ROUNDS = 10;

const positive = (raw: string | undefined, fallback: number) => {
  const value = Number(raw);
  return Number.isFinite(value) && value > 0 ? value : fallback;
};

/**
 * Messaggi al giorno per utente: protegge dai costi imprevisti. I tester
 * (pagati dal proprietario) hanno un limite più basso.
 */
export function dailyMessageLimit(level: "owner" | "tester"): number {
  return level === "owner" ? positive(process.env.COACH_DAILY_LIMIT, 150) : positive(process.env.COACH_TESTER_DAILY_LIMIT, 30);
}

let client: Anthropic | null = null;

export function anthropic(): Anthropic {
  client ??= new Anthropic({ maxRetries: 2 });
  return client;
}
