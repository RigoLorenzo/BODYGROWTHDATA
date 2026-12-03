import { Suspense } from "react";
import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { isCoachConfigured } from "@/lib/coach/access-rules";
import { PLAN_PATH } from "@/lib/routes";
import { PlanImportFlow } from "@/components/plan-import/plan-import-flow";

export const metadata = { title: "Carica il tuo piano" };

/** Sezione Piano › Carica: il piano che l'utente ha già, da file */
export default function PlanImportPage() {
  return (
    <div className="container mx-auto max-w-xl px-4 pb-10 pt-3">
      <Link href={PLAN_PATH} className="-ml-2 flex h-10 w-fit items-center gap-1 rounded-full pl-1 pr-3 text-sm text-muted-foreground active:bg-muted">
        <ChevronLeft className="h-5 w-5" aria-hidden /> Piano
      </Link>
      <h1 className="mt-1 font-display text-4xl font-extrabold uppercase leading-none">Carica il tuo piano</h1>
      <p className="mt-3 text-sm text-muted-foreground">
        Hai già una scheda? Carica il PDF, il file Excel o una foto: l&apos;app la legge, ti chiede ciò che non è scritto e imposta
        giorni ed esercizi. Il nuovo piano diventa quello attivo.
      </p>
      <div className="mt-6">
        {isCoachConfigured() ? (
          <Suspense>
            <PlanImportFlow next={PLAN_PATH} />
          </Suspense>
        ) : (
          <p className="rounded-3xl bg-muted/60 p-6 text-sm text-muted-foreground">
            Il caricamento dei piani non è disponibile al momento. Puoi crearlo a mano da{" "}
            <Link href="/programs/new" className="font-semibold text-foreground underline">
              Crea un piano
            </Link>
            .
          </p>
        )}
      </div>
    </div>
  );
}
