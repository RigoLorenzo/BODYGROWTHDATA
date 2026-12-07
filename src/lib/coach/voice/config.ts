/**
 * Voce del Coach: trascrizione (STT) e lettura delle risposte (TTS).
 *
 * Ogni parte ha un fornitore cloud opzionale, attivo solo se la sua chiave è
 * su Vercel; senza chiave l'app usa la voce e il riconoscimento del telefono
 * (gratis, qualità variabile). Le chiavi restano solo lato server.
 *
 * - STT: OpenAI (OPENAI_API_KEY), modello in VOICE_STT_MODEL
 * - TTS: ElevenLabs (ELEVENLABS_API_KEY), voce in ELEVENLABS_VOICE_ID
 */

export const DEFAULT_STT_MODEL = "gpt-4o-mini-transcribe";
/** Flash: bassa latenza, multilingue (italiano incluso) */
export const DEFAULT_TTS_MODEL = "eleven_flash_v2_5";
/** Voce multilingue predefinita di ElevenLabs; si cambia con ELEVENLABS_VOICE_ID */
export const DEFAULT_VOICE_ID = "21m00Tcm4TlvDq8ikWAM";

/** Audio massimo per richiesta: sotto il limite di 4,5 MB del corpo su Vercel */
export const MAX_AUDIO_BYTES = 4 * 1024 * 1024;
/** Durata massima di un messaggio vocale */
export const MAX_AUDIO_SECONDS = 120;
/** Testo massimo per una lettura: una o poche frasi alla volta */
export const MAX_SPEAK_CHARS = 1200;

const key = (name: string) => process.env[name]?.trim() || null;

export const sttKey = () => key("OPENAI_API_KEY");
export const ttsKey = () => key("ELEVENLABS_API_KEY");
export const sttModel = () => key("VOICE_STT_MODEL") ?? DEFAULT_STT_MODEL;
export const ttsModel = () => key("VOICE_TTS_MODEL") ?? DEFAULT_TTS_MODEL;
export const ttsVoice = () => key("ELEVENLABS_VOICE_ID") ?? DEFAULT_VOICE_ID;

/** Quali parti hanno il fornitore cloud: il resto lo fa il telefono */
export const cloudVoice = () => ({ stt: Boolean(sttKey()), tts: Boolean(ttsKey()) });

const positive = (raw: string | undefined, fallback: number) => {
  const value = Number(raw);
  return Number.isFinite(value) && value > 0 ? value : fallback;
};

/** Limiti giornalieri per utente: proteggono dai costi imprevisti */
export function dailyVoiceLimits(level: "owner" | "tester") {
  return level === "owner"
    ? { sttSeconds: positive(process.env.VOICE_DAILY_STT_SECONDS, 3600), ttsChars: positive(process.env.VOICE_DAILY_TTS_CHARS, 60_000) }
    : { sttSeconds: positive(process.env.VOICE_TESTER_STT_SECONDS, 900), ttsChars: positive(process.env.VOICE_TESTER_TTS_CHARS, 15_000) };
}

/**
 * Secondi da conteggiare per un audio: la durata dichiarata dal telefono non
 * è affidabile, quindi vale almeno quella stimata dai byte (~12 kB/s è un
 * bitrate alto per la voce: la stima per difetto resta prudente).
 */
export function billableSeconds(declared: number | null, bytes: number): number {
  const fromBytes = bytes / 12_000;
  const value = Math.max(Number.isFinite(declared ?? NaN) ? declared! : 0, fromBytes, 1);
  return Math.min(Math.ceil(value), MAX_AUDIO_SECONDS);
}
