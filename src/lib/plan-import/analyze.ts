import Anthropic from "@anthropic-ai/sdk";
import { anthropic } from "@/lib/coach/config";
import { extractInstruction, PLAN_IMPORT_SYSTEM_PROMPT, resplitInstruction } from "./prompt";
import { extractionJsonSchema, extractionSchema, type Extraction } from "./schema";
import type { ImportSource } from "./files";
import type { LibraryItem } from "./sanitize";

/**
 * Lettura del piano con Claude. Opus 5.5: un'importazione è rara e un errore
 * di lettura costa caro all'utente, quindi si privilegia la precisione.
 * Output strutturato (JSON Schema) e poi validato di nuovo con zod.
 */
export const PLAN_IMPORT_MODEL = "claude-opus-5-5";
const MAX_OUTPUT_TOKENS = 32_000;
/** Se un controllo di sicurezza rifiuta per errore, la richiesta riparte su un modello di riserva */
const BETAS = ["server-side-fallback-2026-07-01"];

type Block = Anthropic.Beta.BetaContentBlockParam;

export class PlanImportError extends Error {
  constructor(
    message: string,
    readonly status = 502
  ) {
    super(message);
    this.name = "PlanImportError";
  }
}

export interface AnalysisResult {
  extraction: Extraction;
  usage: unknown;
}

/** Libreria numerata: prima quella pubblica (uguale per tutti, in cache), poi gli esercizi dell'utente */
export function libraryBlocks(publicCount: number, library: LibraryItem[], aliases: Map<string, string[]>): Block[] {
  const line = (item: LibraryItem, i: number) => {
    const extra = aliases.get(item.id)?.slice(0, 4).join(", ");
    return `${i + 1}. ${item.name}${extra ? ` [${extra}]` : ""}`;
  };
  const publicLines = library.slice(0, publicCount).map(line).join("\n");
  const customLines = library.slice(publicCount).map((item, i) => line(item, publicCount + i)).join("\n");
  return [
    { type: "text", text: `# Libreria esercizi dell'app\n${publicLines}`, cache_control: { type: "ephemeral" } },
    { type: "text", text: `# Esercizi creati dall'utente\n${customLines || "(nessuno)"}` },
  ];
}

function sourceBlocks(sources: ImportSource[]): Block[] {
  return sources.flatMap((source, i): Block[] => {
    const label: Block = { type: "text", text: `## File ${i + 1} di ${sources.length}: ${source.name}` };
    if (source.kind === "pdf") {
      return [label, { type: "document", source: { type: "base64", media_type: "application/pdf", data: source.base64 } }];
    }
    if (source.kind === "image") {
      return [label, { type: "image", source: { type: "base64", media_type: source.mediaType, data: source.base64 } }];
    }
    return [label, { type: "text", text: source.text }];
  });
}

async function runExtraction(content: Block[]): Promise<AnalysisResult> {
  let message: Anthropic.Beta.BetaMessage;
  try {
    const stream = anthropic().beta.messages.stream({
      model: PLAN_IMPORT_MODEL,
      max_tokens: MAX_OUTPUT_TOKENS,
      betas: BETAS,
      fallbacks: "default",
      output_config: { effort: "high", format: { type: "json_schema", schema: extractionJsonSchema() } },
      system: [{ type: "text", text: PLAN_IMPORT_SYSTEM_PROMPT, cache_control: { type: "ephemeral" } }],
      messages: [{ role: "user", content }],
    });
    message = await stream.finalMessage();
  } catch (error) {
    if (error instanceof Anthropic.RateLimitError) throw new PlanImportError("Servizio occupato: riprova tra qualche minuto.", 503);
    if (error instanceof Anthropic.BadRequestError) {
      console.error("plan import: bad request", error.message);
      throw new PlanImportError("Il file non può essere letto (troppo grande o danneggiato). Prova con un PDF più piccolo o con una foto.", 422);
    }
    if (error instanceof Anthropic.APIError) {
      console.error("plan import: api error", error.status, error.message);
      throw new PlanImportError("Lettura non riuscita. Riprova tra poco.");
    }
    throw error;
  }

  if (message.stop_reason === "refusal") throw new PlanImportError("Questo file non può essere analizzato.", 422);
  if (message.stop_reason === "max_tokens") {
    throw new PlanImportError("Il piano è troppo lungo per essere letto in una volta. Carica una parte alla volta.", 422);
  }

  const raw = message.content
    .filter((b): b is Anthropic.Beta.BetaTextBlock => b.type === "text")
    .map((b) => b.text)
    .join("");
  const parsed = extractionSchema.safeParse(safeJson(raw));
  if (!parsed.success) {
    console.error("plan import: invalid output", parsed.error.issues.slice(0, 5));
    throw new PlanImportError("Lettura non riuscita. Riprova tra poco.");
  }
  return { extraction: parsed.data, usage: message.usage };
}

function safeJson(raw: string): unknown {
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export function analyzeFiles(library: Block[], sources: ImportSource[]): Promise<AnalysisResult> {
  return runExtraction([...library, ...sourceBlocks(sources), { type: "text", text: extractInstruction() }]);
}

/** Seconda lettura dalla trascrizione, quando l'utente ha detto in quanti giorni è diviso */
export function resplitTranscript(library: Block[], transcript: string, days: number): Promise<AnalysisResult> {
  return runExtraction([
    ...library,
    { type: "text", text: `## Trascrizione del piano\n${transcript}` },
    { type: "text", text: resplitInstruction(days) },
  ]);
}
