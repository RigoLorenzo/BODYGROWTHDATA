export const runtime = "nodejs";
import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { isPushConfigured, sendTest, TestLimitError } from "@/lib/notifications/send";

/** Notifica di prova a tutti i dispositivi dell'utente */
export async function POST() {
  const session = await auth().catch(() => null);
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!isPushConfigured()) return NextResponse.json({ error: "Notifiche non configurate sul server" }, { status: 503 });
  try {
    const delivered = await sendTest(session.user.id);
    if (delivered === 0) return NextResponse.json({ error: "Nessun dispositivo ha ricevuto la notifica. Riattivale da qui." }, { status: 409 });
    return NextResponse.json({ delivered });
  } catch (error) {
    if (error instanceof TestLimitError) return NextResponse.json({ error: "Hai già fatto abbastanza prove per oggi." }, { status: 429 });
    throw error;
  }
}
