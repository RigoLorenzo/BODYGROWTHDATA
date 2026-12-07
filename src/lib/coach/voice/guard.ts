import { NextResponse } from "next/server";
import { hasCoachConsent } from "../access";
import { coachUser } from "../guard";

/** Coach attivo e consenso all'invio dei dati: la voce passa da fornitori esterni */
export async function voiceUser(): Promise<{ userId: string; level: "owner" | "tester" } | { response: NextResponse }> {
  const guard = await coachUser();
  if ("response" in guard) return guard;
  if (!(await hasCoachConsent(guard.userId))) {
    return { response: NextResponse.json({ error: "Per usare il Coach serve il tuo consenso all'invio dei dati." }, { status: 403 }) };
  }
  return guard;
}
