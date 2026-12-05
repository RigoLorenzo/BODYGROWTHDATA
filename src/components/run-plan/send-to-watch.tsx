"use client";

import { Copy, Download, RefreshCw, Watch } from "lucide-react";
import { toast } from "@/hooks/use-toast";
import { describeSegment, summarizeRunWorkout, type RunWorkout } from "@/lib/run-workout";

/** Passi in testo, per crearli a mano nell'app dell'orologio */
export function workoutAsText(name: string, workout: RunWorkout): string {
  const lines = workout.segments.length ? workout.segments.map((s) => `• ${describeSegment(s)}`) : [`• ${summarizeRunWorkout(workout)}`];
  return [name, ...lines].join("\n");
}

function Step({ n, children }: { n: number; children: React.ReactNode }) {
  return (
    <li className="flex gap-3">
      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-bold">{n}</span>
      <span className="text-sm">{children}</span>
    </li>
  );
}

/**
 * Come portare l'allenamento sull'orologio. Garmin: file FIT (i passi con
 * passo obiettivo e ripetute compaiono sull'orologio). Gli altri orologi non
 * accettano allenamenti da app esterne: si copiano i passi.
 */
export function SendToWatch({ id, name, workout }: { id: string; name: string; workout: RunWorkout }) {
  const copy = async () => {
    const ok = await navigator.clipboard.writeText(workoutAsText(name, workout)).then(
      () => true,
      () => false
    );
    toast(ok ? { title: "Passi copiati" } : { title: "Copia non riuscita", variant: "destructive" });
  };

  return (
    <section id="invia" className="space-y-4 rounded-3xl bg-card p-5 ring-1 ring-border/60">
      <h2 className="flex items-center gap-2 font-semibold">
        <Watch className="h-5 w-5" aria-hidden /> Invia all&apos;orologio
      </h2>

      <div className="space-y-3">
        <p className="text-sm font-semibold">Garmin</p>
        <a
          href={`/api/planned-runs/${id}/fit`}
          download
          className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-foreground text-sm font-semibold text-background active:scale-[0.99]"
        >
          <Download className="h-4 w-4" aria-hidden /> Scarica l&apos;allenamento (.fit)
        </a>
        <ol className="space-y-2">
          <Step n={1}>Collega l&apos;orologio al computer con il cavo.</Step>
          <Step n={2}>
            Copia il file nella cartella <strong>GARMIN › NewFiles</strong> dell&apos;orologio.
          </Step>
          <Step n={3}>
            Scollega l&apos;orologio: nell&apos;attività Corsa lo trovi in <strong>Allenamento › Allenamenti</strong>, con passo obiettivo e ripetute.
          </Step>
        </ol>
        <p className="text-xs text-muted-foreground">
          L&apos;invio diretto dal telefono a Garmin Connect arriverà quando Garmin abiliterà l&apos;app: per ora serve il computer.
        </p>
      </div>

      <div className="space-y-2 border-t border-border/60 pt-4">
        <p className="text-sm font-semibold">Altri orologi</p>
        <p className="text-sm text-muted-foreground">
          Amazfit, Xiaomi, Apple Watch e gli altri non ricevono allenamenti da app esterne: copia i passi e crealo nell&apos;app
          dell&apos;orologio.
        </p>
        <button type="button" onClick={copy} className="flex h-11 w-full items-center justify-center gap-2 rounded-2xl bg-muted text-sm font-medium">
          <Copy className="h-4 w-4" aria-hidden /> Copia i passi
        </button>
      </div>

      <p className="flex gap-2 rounded-2xl bg-muted/60 p-3 text-xs text-muted-foreground">
        <RefreshCw className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
        Dopo la corsa sincronizza l&apos;orologio: l&apos;app abbina la corsa a questo allenamento e la confronta con il previsto, anche
        se hai corso in modo diverso.
      </p>
    </section>
  );
}
