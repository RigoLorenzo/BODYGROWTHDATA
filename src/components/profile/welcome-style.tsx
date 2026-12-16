"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight } from "lucide-react";
import { toast } from "@/hooks/use-toast";
import type { TrainingStyle } from "@/lib/training-style";
import { TrainingStylePicker, saveTrainingStyle } from "./training-style-picker";
import { PrimaryAction } from "@/components/ui/primary-action";
import { StepIndicator } from "@/components/onboarding/step-indicator";
import type { StepPosition } from "@/lib/onboarding-steps";
import { suggestedSports, type Sport } from "@/lib/sports";
import { SportPicker } from "@/components/sports/sport-picker";
import { saveSports } from "@/components/sports/use-sports";

/** Benvenuto: si sceglie lo stile, poi si entra nell'app (o si torna all'invito) */
export function WelcomeStyle({ name, next = "/dashboard", step }: { name: string | null; next?: string; step: StepPosition }) {
  const router = useRouter();
  const [style, setStyle] = useState<TrainingStyle | null>(null);
  // Proposti dallo stile finché non li tocchi tu
  const [sports, setSports] = useState<Sport[] | null>(null);
  const [saving, setSaving] = useState(false);
  const shownSports = sports ?? suggestedSports(style);

  const save = async () => {
    if (!style) return;
    setSaving(true);
    try {
      await Promise.all([saveTrainingStyle(style), saveSports(shownSports)]);
      router.replace(next);
      router.refresh();
    } catch {
      toast({ title: "Non salvato", description: "Controlla la connessione e riprova.", variant: "destructive" });
      setSaving(false);
    }
  };

  return (
    <div className="container mx-auto max-w-xl px-4 pb-32 pt-8">
      <StepIndicator {...step} className="mb-4" />
      <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">{name ? `Ciao ${name}` : "Benvenuto"}</p>
      <h1 className="mt-1 font-display text-4xl font-extrabold uppercase leading-none">Che allenamento fai?</h1>
      <p className="mt-3 text-sm text-muted-foreground">
        Ogni stile misura i progressi in modo diverso: chi fa bodybuilding guarda il lavoro sui muscoli, chi fa powerlifting il
        massimo che riesce ad alzare, chi corre la strada e il ritmo. Scegli quello più vicino a te: l&apos;app ti mostrerà per primi
        i numeri che contano. Tutti i dati restano sempre visibili e puoi cambiare idea quando vuoi dalle Impostazioni.
      </p>

      <div className="mt-6">
        <TrainingStylePicker value={style} onChange={setStyle} />
      </div>

      {style && (
        <section className="mt-8" aria-labelledby="welcome-sports">
          <h2 id="welcome-sports" className="font-display text-2xl font-extrabold uppercase leading-none">
            Quali sport fai?
          </h2>
          <p className="mt-2 text-sm text-muted-foreground">
            Scegline quanti vuoi: nel Riepilogo avrai le statistiche di ognuno. Puoi cambiarli dalle Impostazioni.
          </p>
          <div className="mt-4">
            <SportPicker value={shownSports} onChange={setSports} />
          </div>
        </section>
      )}

      <div className="fixed inset-x-0 bottom-0 border-t border-border/60 bg-background px-4 pb-[calc(1rem+env(safe-area-inset-bottom))] pt-3">
        <PrimaryAction onClick={save} disabled={!style} loading={saving} className="mx-auto max-w-xl">
          {saving ? "Salvataggio…" : "Continua"} {!saving && <ArrowRight className="h-5 w-5" aria-hidden />}
        </PrimaryAction>
      </div>
    </div>
  );
}
