export const runtime = "nodejs";
import { NextResponse } from "next/server";
import { coachUser } from "@/lib/coach/guard";
import { cloudVoice } from "@/lib/coach/voice/config";

/** Quali parti della voce passano dal server: il resto lo fa il telefono */
export async function GET() {
  const guard = await coachUser();
  if ("response" in guard) return guard.response;
  return NextResponse.json(cloudVoice(), { headers: { "Cache-Control": "private, max-age=300" } });
}
