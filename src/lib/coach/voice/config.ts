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

/**
 * Il telefono registra a 64 kbps (8 kB/s): la durata si stima dai byte, che
 * non si possono falsare verso il basso senza ridurre la qualità. Un audio
 * più compresso resta comunque limitato da MAX_AUDIO_BYTES, e la quota del
 * giorno si chiude alla richiesta successiva.
 */
export const RECORDING_BITRATE = 64_000;
const BYTES_PER_SECOND = RECORDING_BITRATE / 8;
/** Durata massima accettata per un messaggio (la registrazione si chiude a 90 s) */
export const MAX_AUDIO_SECONDS = 180;
/** Audio massimo per richiesta: 90 s anche dove il telefono ignora il bitrate (iOS, ~128 kbps) */
export const MAX_AUDIO_BYTES = 1_500_000;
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
 * Secondi da conteggiare per un audio: il più alto tra la durata dichiarata
 * e quella stimata dai byte. Oltre MAX_AUDIO_SECONDS l'audio si rifiuta
 * (null): non si manda al fornitore conteggiandone solo una parte.
 */
export function billableSeconds(declared: number | null, bytes: number): number | null {
  const claimed = Number.isFinite(declared ?? NaN) && declared! > 0 ? declared! : 0;
  const seconds = Math.ceil(Math.max(claimed, bytes / BYTES_PER_SECOND, 1));
  return seconds > MAX_AUDIO_SECONDS ? null : seconds;
}
