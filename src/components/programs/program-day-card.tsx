"use client";

import type { ReactNode } from "react";
import { Play } from "lucide-react";
import { RunWorkoutCard } from "@/components/run-plan/run-workout-card";
import { Button } from "@/components/ui/button";
import { parseRunWorkout } from "@/lib/run-workout";
import { splitDayName } from "@/lib/plan-format";
import { formatPlanTarget, trackingOf } from "@/lib/tracking";
import type { LastRunResult, PlanExercise } from "@/types";

const formatRest = (s: number) => (s >= 60 ? `${Math.floor(s / 60)}'${s % 60 ? `${s % 60}"` : ""}` : `${s}"`);

/** Il minimo che serve per mostrare un giorno: piano attivo, dettaglio o preparazione */
export interface CardDay {
  id: string;
  name: string;
  dayIndex: number;
  workoutType: string;
  run?: unknown;
  lastRun?: LastRunResult | null;
  exercises: (PlanExercise & { id: string; restSeconds: number; rpe: number | null })[];
}

/** Un giorno del piano: esercizi con obiettivi, corsa prevista e avvio */
export function ProgramDayCard({
  day,
  index,
  isNext,
  onStart,
  starting,
  badge,
}: {
  day: CardDay;
  index: number;
  isNext?: boolean;
  onStart: () => void;
  starting?: boolean;
  /** Etichetta accanto al titolo (es. "Fatto 12/1") */
  badge?: ReactNode;
}) {
  const { code, title } = splitDayName(day.name, index);
  const totalSets = day.exercises.reduce((sum, ex) => sum + ex.sets, 0);
  const hasRun = parseRunWorkout(day.run) != null;

  return (
    <section className="overflow-hidden rounded-3xl border border-border/60 bg-card">
      <div className="flex items-end gap-3 p-5 pb-3">
        <span className="font-display text-5xl font-extrabold uppercase leading-[0.8]">{code}</span>
        <div className="min-w-0">
          {(isNext || badge) && (
            <div className="mb-1 flex flex-wrap gap-1">
              {isNext && (
                <span className="inline-block rounded-full bg-brand/20 px-2 py-0.5 text-[11px] font-bold uppercase tracking-wider text-brand-strong">
                  Prossimo
                </span>
              )}
              {badge}
            </div>
          )}
          <p className="font-display text-lg font-bold uppercase leading-tight">{title}</p>
          <p className="text-xs text-muted-foreground">
            {day.exercises.length > 0 || !hasRun ? `${day.exercises.length} esercizi · ${totalSets} serie` : "Corsa"}
            {day.exercises.length > 0 && hasRun ? " · con corsa" : ""}
          </p>
        </div>
      </div>

      <RunWorkoutCard run={day.run} lastRun={day.lastRun} />

      {(day.exercises.length > 0 || !hasRun) && (
        <ol className="border-t border-border/50">
          {day.exercises.map((ex, i) => (
            <li key={ex.id} className="flex gap-3 border-b border-border/40 px-5 py-3 last:border-0">
              <span className="pt-0.5 font-display text-sm font-bold tabular-nums text-muted-foreground">
                {String(i + 1).padStart(2, "0")}
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium leading-tight">{ex.exercise?.nameIt ?? ex.exercise?.name}</p>
                {ex.exercise?.nameIt && <p className="text-xs leading-tight text-muted-foreground">{ex.exercise.name}</p>}
                {ex.notes && <p className="mt-1 text-xs text-primary/80">{ex.notes}</p>}
              </div>
              <div className="shrink-0 text-right">
                <p className="font-display text-lg font-bold leading-tight tabular-nums">
                  {formatPlanTarget(trackingOf(ex.exercise?.trackingType), ex)}
                </p>
                <p className="text-[11px] tabular-nums text-muted-foreground">
                  {[ex.restSeconds > 0 ? `rec. ${formatRest(ex.restSeconds)}` : null, ex.rpe ? `RPE ${ex.rpe}` : null]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              </div>
            </li>
          ))}
          {day.exercises.length === 0 && (
            <li className="px-5 py-4 text-sm text-muted-foreground">Nessun esercizio: aggiungili da Modifica.</li>
          )}
        </ol>
      )}

      {day.exercises.length > 0 && (
        <div className="p-3">
          <Button variant="outline" className="h-11 w-full" onClick={onStart} disabled={starting}>
            <Play className="mr-2 h-4 w-4" /> Allena {code}
          </Button>
        </div>
      )}
    </section>
  );
}
