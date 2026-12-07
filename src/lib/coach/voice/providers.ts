import { sttKey, sttModel, ttsKey, ttsModel, ttsVoice } from "./config";

export class VoiceProviderError extends Error {}

const TIMEOUT_MS = 30_000;

/** Trascrive un messaggio vocale in italiano (OpenAI); `seconds` se il fornitore la riporta */
export async function transcribe(audio: Blob, fileName: string): Promise<{ text: string; seconds: number | null }> {
  const apiKey = sttKey();
  if (!apiKey) throw new VoiceProviderError("Trascrizione non configurata");
  const form = new FormData();
  form.append("file", audio, fileName);
  form.append("model", sttModel());
  form.append("language", "it");
  form.append("response_format", "json");
  // Aiuta con i termini di allenamento senza cambiare il senso
  form.append("prompt", "Conversazione con un coach di palestra e corsa: serie, ripetizioni, RPE, passo, km, chili.");

  const res = await fetch("https://api.openai.com/v1/audio/transcriptions", {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}` },
    body: form,
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!res.ok) throw new VoiceProviderError(`Trascrizione fallita (${res.status})`);
  const body = (await res.json().catch(() => null)) as { text?: unknown; usage?: { type?: unknown; seconds?: unknown } } | null;
  const seconds = body?.usage?.type === "duration" && typeof body.usage.seconds === "number" ? body.usage.seconds : null;
  return { text: typeof body?.text === "string" ? body.text.trim() : "", seconds };
}

/** Legge un testo con la voce del Coach (ElevenLabs): restituisce l'MP3 in streaming */
export async function synthesize(text: string): Promise<ReadableStream<Uint8Array>> {
  const apiKey = ttsKey();
  if (!apiKey) throw new VoiceProviderError("Voce non configurata");
  const voice = encodeURIComponent(ttsVoice());
  const res = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${voice}/stream?output_format=mp3_44100_64`, {
    method: "POST",
    headers: { "xi-api-key": apiKey, "Content-Type": "application/json", Accept: "audio/mpeg" },
    body: JSON.stringify({ text, model_id: ttsModel(), language_code: "it" }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!res.ok || !res.body) throw new VoiceProviderError(`Voce non disponibile (${res.status})`);
  return res.body;
}
