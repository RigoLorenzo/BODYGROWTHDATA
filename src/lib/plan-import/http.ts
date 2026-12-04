import { NextResponse } from "next/server";
import { InvalidExercisesError } from "@/lib/program-writer";
import { PlanImportError } from "./analyze";
import { UnsupportedFileError } from "./files";
import { ImportAlreadyHandledError, ImportNotFoundError, MissingAnswersError } from "./store";

/** Errori noti delle importazioni → risposta HTTP con un messaggio per l'utente */
export function importErrorResponse(error: unknown): NextResponse {
  if (error instanceof UnsupportedFileError) return NextResponse.json({ error: error.message }, { status: 415 });
  if (error instanceof PlanImportError) return NextResponse.json({ error: error.message }, { status: error.status });
  if (error instanceof ImportNotFoundError) return NextResponse.json({ error: "Importazione non trovata." }, { status: 404 });
  if (error instanceof ImportAlreadyHandledError) {
    return NextResponse.json({ error: "Questa importazione è già stata completata." }, { status: 409 });
  }
  if (error instanceof MissingAnswersError) {
    return NextResponse.json({ error: "Rispondi a tutte le domande.", missing: error.questionIds }, { status: 400 });
  }
  if (error instanceof InvalidExercisesError) {
    return NextResponse.json({ error: "Uno degli esercizi scelti non è disponibile. Scegline un altro." }, { status: 400 });
  }
  console.error("plan import", error);
  return NextResponse.json({ error: "Errore inatteso. Riprova." }, { status: 500 });
}
