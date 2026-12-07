export const runtime = "nodejs";
export const maxDuration = 60;
import { NextResponse } from "next/server";
import { z } from "zod";
import { MAX_SPEAK_CHARS, ttsKey } from "@/lib/coach/voice/config";
import { voiceUser } from "@/lib/coach/voice/guard";
import { synthesize, VoiceProviderError } from "@/lib/coach/voice/providers";
import { refundVoice, reserveVoice } from "@/lib/coach/voice/usage";

const bodySchema = z.object({ text: z.string().trim().min(1).max(MAX_SPEAK_CHARS) });

/** Testo → voce del Coach (MP3 in streaming) */
export async function POST(req: Request) {
  const guard = await voiceUser();
  if ("response" in guard) return guard.response;
  if (!ttsKey()) return NextResponse.json({ error: "Voce non configurata" }, { status: 503 });

  const parsed = bodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Testo non valido" }, { status: 400 });
  const { text } = parsed.data;

  if (!(await reserveVoice(guard.userId, guard.level, "ttsChars", text.length))) {
    return NextResponse.json({ error: "Voce del Coach esaurita per oggi" }, { status: 429 });
  }
  try {
    const audio = await synthesize(text);
    return new Response(audio, { headers: { "Content-Type": "audio/mpeg", "Cache-Control": "no-store" } });
  } catch (error) {
    await refundVoice(guard.userId, "ttsChars", text.length);
    if (error instanceof VoiceProviderError) return NextResponse.json({ error: "Voce non disponibile" }, { status: 502 });
    throw error;
  }
}
