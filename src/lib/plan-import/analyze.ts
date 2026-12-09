import Anthropic from "@anthropic-ai/sdk";
import { anthropic, DEFAULT_MODEL, refusalFallback } from "@/lib/coach/config";
import { extractInstruction, PLAN_IMPORT_SYSTEM_PROMPT, resplitInstruction } from "./prompt";
import { extractionJsonSchema, parseExtraction, type Extraction } from "./schema";
import { isTextOnly, type ImportSource } from "./files";
import type { LibraryItem } from "./sanitize";

/**
 * Lettura del piano con Claude. Haiku 5.5 con ragionamento alto: legge PDF,
 * fogli e foto a una frazione del costo; PLAN_IMPORT_MODEL su Vercel per
 * cambiarlo. Output strutturato (JSON Schema) e poi validato di nuovo con zod.
 */
export const PLAN_IMPORT_MODEL = process.env.PLAN_IMPORT_MODEL?.trim() || DEFAULT_MODEL;
const MAX_OUTPUT_TOKENS = 32_000;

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

function withFallback() {
  const { betas, fallbacks } = refusalFallback(PLAN_IMPORT_MODEL);
  return { betas, ...(fallbacks && { fallbacks }) };
}

async function runExtraction(content: Block[]): Promise<AnalysisResult> {
  let message: Anthropic.Beta.BetaMessage;
  try {
    const stream = anthropic().beta.messages.stream({
      model: PLAN_IMPORT_MODEL,
      max_tokens: MAX_OUTPUT_TOKENS,
      ...withFallback(),
      output_config: { effort: "high", format: { type: "json_schema", schema: extractionJsonSchema() } },
      system: [{ type: "text", text: PLAN_IMPORT_SYSTEM_PROMPT, cache_control: { type: "ephemeral" } }],
      messages: [{ role: "user", content }],
    });
    message = await stream.finalMessage();
  } catch (error) {
    if (error instanceof Anthropic.RateLimitError) throw new PlanImportError("Servizio occupato: riprova tra qualche minuto.", 503);
    if (error instanceof Anthropic.BadRequestError) {
      console.error("plan import: bad request", error.message);
      const message = badRequestMessage(error.message);
      throw message ? new PlanImportError(message, 422) : new PlanImportError("Lettura non riuscita. Riprova tra poco.");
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
  const parsed = parseExtraction(safeJson(raw));
  if ("issues" in parsed) {
    console.error("plan import: invalid output", parsed.issues);
    throw new PlanImportError("Lettura non riuscita. Riprova tra poco.");
  }
  return { extraction: parsed.data, usage: message.usage };
}

/**
 * Errore della richiesta → messaggio per l'utente, solo se dipende dal file:
 * "troppo lungo" e "illeggibile" hanno rimedi diversi. Gli altri (es. schema
 * rifiutato) sono errori dell'app: null, messaggio generico e log.
 */
export function badRequestMessage(detail: string): string | null {
  if (/prompt is too long|context (window|length)|too many (tokens|pages)|maximum of \d+ (pdf )?pages/i.test(detail)) {
    return "Il piano è troppo lungo da leggere in una volta: carica solo le pagine di una o due settimane.";
  }
  if (/pdf|document|image|media/i.test(detail) && !/schema/i.test(detail)) {
    return "Il file non si riesce a leggere. Se è un PDF scansionato o protetto, carica le foto delle pagine.";
  }
  return null;
}

function safeJson(raw: string): unknown {
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export function analyzeFiles(library: Block[], sources: ImportSource[]): Promise<AnalysisResult> {
  // Testo già leggibile: si salva com'è, il modello non lo ricopia (più veloce, niente limite di output)
  const instruction = extractInstruction(isTextOnly(sources));
  return runExtraction([...library, ...sourceBlocks(sources), { type: "text", text: instruction }]);
}

/** Seconda lettura dalla trascrizione, quando l'utente ha detto in quanti giorni è diviso */
export function resplitTranscript(library: Block[], transcript: string, days: number): Promise<AnalysisResult> {
  return runExtraction([
    ...library,
    { type: "text", text: `## Trascrizione del piano\n${transcript}` },
    { type: "text", text: resplitInstruction(days) },
  ]);
}
