"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { FileUp } from "lucide-react";
import { PrimaryAction } from "@/components/ui/primary-action";
import { PlanImportFlow } from "./plan-import-flow";
import { StepIndicator } from "@/components/onboarding/step-indicator";
import type { StepPosition } from "@/lib/onboarding-steps";

/** Benvenuto: "Hai già un piano?" Sì → si carica subito; no → si prosegue */
export function WelcomePlan({ next, resuming, step }: { next: string; resuming: boolean; step: StepPosition }) {
  const [uploading, setUploading] = useState(resuming);

  return (
    <div className="container mx-auto max-w-xl px-4 pb-10 pt-8">
      <StepIndicator {...step} />
      <h1 className="mt-1 font-display text-4xl font-extrabold uppercase leading-none">Hai già un piano di allenamento?</h1>
      <p className="mt-3 text-sm text-muted-foreground">
        Se hai una scheda dal tuo personal trainer o fatta da te, caricala ora: PDF, Excel o una foto. L&apos;app la legge, ti
        chiede ciò che non è scritto e imposta giorni ed esercizi. Potrai farlo anche dopo, dalla sezione Piano.
      </p>

      <div className="mt-6">
        {uploading ? (
          <Suspense>
            <PlanImportFlow next={next} onSkip={{ href: next, label: "Salta, lo carico dopo" }} />
          </Suspense>
        ) : (
          <div className="space-y-2">
            <PrimaryAction onClick={() => setUploading(true)}>
              <FileUp className="h-5 w-5" aria-hidden /> Sì, carica il mio piano
            </PrimaryAction>
            <Link
              href={next}
              className="flex min-h-12 w-full items-center justify-center rounded-2xl text-sm font-semibold text-muted-foreground active:bg-muted"
            >
              No, continua
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}
