export const runtime = "nodejs";
export const maxDuration = 60;
import { NextResponse } from "next/server";
import { billableSeconds, MAX_AUDIO_BYTES, sttKey } from "@/lib/coach/voice/config";
import { voiceUser } from "@/lib/coach/voice/guard";
import { transcribe, VoiceProviderError } from "@/lib/coach/voice/providers";
import { chargeVoice, refundVoice, reserveVoice } from "@/lib/coach/voice/usage";

const AUDIO_TYPES = /^audio\/(webm|mp4|m4a|x-m4a|aac|mpeg|ogg|wav|x-wav)(;.*)?$/;
const EXTENSIONS: Record<string, string> = { webm: "webm", mp4: "m4a", m4a: "m4a", "x-m4a": "m4a", aac: "m4a", mpeg: "mp3", ogg: "ogg", wav: "wav", "x-wav": "wav" };

/** Messaggio vocale → testo. L'audio non viene salvato */
export async function POST(req: Request) {
  const guard = await voiceUser();
  if ("response" in guard) return guard.response;
  if (!sttKey()) return NextResponse.json({ error: "Trascrizione non configurata" }, { status: 503 });

  const form = await req.formData().catch(() => null);
  const audio = form?.get("audio");
  if (!(audio instanceof Blob) || audio.size === 0) return NextResponse.json({ error: "Audio mancante" }, { status: 400 });
  if (audio.size > MAX_AUDIO_BYTES) return NextResponse.json({ error: "Messaggio troppo lungo" }, { status: 413 });
  const type = audio.type.toLowerCase();
  const match = AUDIO_TYPES.exec(type);
  if (!match) return NextResponse.json({ error: "Formato audio non supportato" }, { status: 415 });

  const seconds = billableSeconds(Number(form?.get("seconds")), audio.size);
  if (seconds == null) return NextResponse.json({ error: "Messaggio troppo lungo" }, { status: 413 });
  if (!(await reserveVoice(guard.userId, guard.level, "sttSeconds", seconds))) {
    return NextResponse.json({ error: "Hai finito i minuti di voce di oggi. Puoi continuare scrivendo." }, { status: 429 });
  }

  try {
    const { text, seconds: actual } = await transcribe(audio, `voce.${EXTENSIONS[match[1]] ?? "webm"}`);
    // Se il fornitore riporta una durata maggiore, conta quella (anche oltre il limite: blocca le richieste dopo)
    if (actual && actual > seconds) await chargeVoice(guard.userId, "sttSeconds", Math.ceil(actual - seconds));
    return NextResponse.json({ text });
  } catch (error) {
    await refundVoice(guard.userId, "sttSeconds", seconds);
    if (error instanceof VoiceProviderError) return NextResponse.json({ error: "Non sono riuscito a capire l'audio. Riprova." }, { status: 502 });
    throw error;
  }
}
