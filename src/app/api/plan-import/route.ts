export const runtime = "nodejs";
export const maxDuration = 300;
import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { hasCoachConsent } from "@/lib/coach/access";
import { AI_CONSENT_REQUIRED } from "@/lib/legal";
import { isCoachConfigured } from "@/lib/coach/access-rules";
import { cleanFileName, MAX_FILES, MAX_TOTAL_BYTES, MAX_TOTAL_TEXT_CHARS, toSource } from "@/lib/plan-import/files";
import { importErrorResponse } from "@/lib/plan-import/http";
import { createImport } from "@/lib/plan-import/store";

/** Carica uno o più file (PDF, Excel, Word, CSV, foto) e li fa leggere all'AI */
export async function POST(req: Request) {
  const session = await auth().catch(() => null);
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!isCoachConfigured()) {
    return NextResponse.json({ error: "L'importazione dei piani non è disponibile al momento." }, { status: 503 });
  }
  if (!(await hasCoachConsent(session.user.id))) {
    return NextResponse.json(
      { error: "Per leggere il piano con l'AI serve il tuo consenso all'invio dei dati.", code: AI_CONSENT_REQUIRED },
      { status: 403 }
    );
  }

  const form = await req.formData().catch(() => null);
  const files = (form?.getAll("files") ?? []).filter((f): f is File => f instanceof File);
  if (files.length === 0) return NextResponse.json({ error: "Nessun file caricato." }, { status: 400 });
  if (files.length > MAX_FILES) return NextResponse.json({ error: `Al massimo ${MAX_FILES} file per volta.` }, { status: 400 });
  const total = files.reduce((sum, f) => sum + f.size, 0);
  if (total > MAX_TOTAL_BYTES) {
    return NextResponse.json(
      { error: "File troppo grandi da inviare (al massimo 4 MB in tutto). Se è un PDF scansionato, carica le foto delle pagine." },
      { status: 413 }
    );
  }

  try {
    const names = files.map((f) => cleanFileName(f.name));
    const sources = await Promise.all(files.map(async (f, i) => toSource(names[i], Buffer.from(await f.arrayBuffer()))));
    const textChars = sources.reduce((sum, s) => sum + (s.kind === "text" ? s.text.length : 0), 0);
    if (textChars > MAX_TOTAL_TEXT_CHARS) {
      return NextResponse.json(
        { error: "Il piano è troppo lungo da leggere in una volta: carica solo le pagine di qualche settimana." },
        { status: 413 }
      );
    }
    const view = await createImport(session.user.id, names, sources);
    return NextResponse.json(view, { status: 201 });
  } catch (error) {
    return importErrorResponse(error);
  }
}
