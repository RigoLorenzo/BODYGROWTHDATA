"use client";

import { AlertTriangle } from "lucide-react";
import { formatRest, needsReps, parseReps } from "@/lib/plan-import/review";
import type { DraftExercise, ImportAnswers, PlanDraft } from "@/lib/plan-import/types";

const key = (kind: string, d: number, e: number) => `${kind}:${d}:${e}`;

function prescription(ex: DraftExercise, d: number, e: number, answers: ImportAnswers): string {
  const parts: string[] = [];
  const sets = ex.sets ?? (answers[key("sets", d, e)] || null);
  if (needsReps(ex.trackingType)) {
    const reps = answers[key("reps", d, e)] ? parseReps(answers[key("reps", d, e)]) : null;
    const min = ex.repsMin ?? reps?.min;
    const max = ex.repsMax ?? reps?.max;
    const repsLabel = min == null ? "?" : min === max || max == null ? `${min}` : `${min}-${max}`;
    parts.push(`${sets ?? "?"} × ${repsLabel}`);
  } else if (sets) {
    parts.push(`${sets} serie`);
  }
  if (ex.targetDuration) parts.push(formatRest(ex.targetDuration));
  if (ex.targetDistance) parts.push(`${ex.targetDistance} m`);
  if (ex.targetCalories) parts.push(`${ex.targetCalories} kcal`);
  const rest = ex.restSeconds ?? (answers.rest ? Number(answers.rest) : null);
  if (rest != null && needsReps(ex.trackingType)) parts.push(`rec. ${formatRest(rest)}`);
  if (ex.rpe) parts.push(`RPE ${ex.rpe}`);
  return parts.join(" · ");
}

/** Il piano come è stato letto: giorni ed esercizi, con ciò che manca segnato da "?" */
export function DraftPreview({ draft, answers }: { draft: PlanDraft; answers: ImportAnswers }) {
  return (
    <section className="space-y-3" aria-label="Piano letto dal file">
      {draft.splitInferred && (
        <p className="flex gap-2 rounded-2xl bg-amber-500/10 px-4 py-3 text-sm">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" aria-hidden />
          Ho diviso gli esercizi in {draft.days.length} giorni seguendo il file. Controlla che siano giusti: potrai spostarli dopo
          con Modifica piano.
        </p>
      )}
      {draft.generalNotes && <p className="rounded-2xl bg-muted/60 px-4 py-3 text-sm text-muted-foreground">{draft.generalNotes}</p>}
      {draft.days.map((day, d) => (
        <div key={d} className="rounded-3xl bg-card p-5 ring-1 ring-border/60">
          <h3 className="font-display text-xl font-bold uppercase tracking-wide">{day.name}</h3>
          <ol className="mt-2 divide-y divide-border/60">
            {day.exercises.map((ex, e) => (
              <li key={e} className="py-2.5">
                <p className="text-sm font-semibold">{ex.confident && ex.exerciseName ? ex.exerciseName : ex.originalName}</p>
                {ex.confident && ex.exerciseName && ex.exerciseName.toLowerCase() !== ex.originalName.toLowerCase() && (
                  <p className="text-xs text-muted-foreground">Nel file: {ex.originalName}</p>
                )}
                <p className="mt-0.5 text-xs tabular-nums text-muted-foreground">{prescription(ex, d, e, answers)}</p>
                {ex.notes && <p className="mt-0.5 text-xs text-muted-foreground">{ex.notes}</p>}
              </li>
            ))}
          </ol>
        </div>
      ))}
    </section>
  );
}
