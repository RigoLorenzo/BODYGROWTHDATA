import { Footprints } from "lucide-react";
import { cn } from "@/lib/utils";
import { describeSegment, formatPace, formatPaceRange, parseRunWorkout, RUN_KIND_LABELS } from "@/lib/run-workout";
import type { LastRunResult } from "@/types";

const PACE_LABELS = { faster: "più veloce del previsto", inside: "nel passo previsto", slower: "più lento del previsto" } as const;

const dateLabel = (iso: string) => new Date(iso).toLocaleDateString("it-IT", { day: "numeric", month: "short" });

function LastRun({ result }: { result: LastRunResult }) {
  const km = (result.distance / 1000).toFixed(1).replace(".", ",");
  return (
    <p className="mt-2 text-xs">
      <span className={cn("font-semibold", result.outcome === "done" ? "text-success" : "text-amber-600")}>
        {result.outcome === "done" ? "Fatto" : "Parziale"}
      </span>{" "}
      il {dateLabel(result.date)} · {km} km
      {result.paceSecPerKm ? ` a ${formatPace(result.paceSecPerKm)}/km` : ""}
      {result.paceVsTarget ? ` · ${PACE_LABELS[result.paceVsTarget]}` : ""}
    </p>
  );
}

/**
 * La corsa di un giorno del piano: tipo, totale, passo e segmenti.
 * `tone="dark"` per la card della Home (sempre scura).
 */
export function RunWorkoutCard({
  run,
  lastRun,
  tone = "light",
}: {
  run: unknown;
  lastRun?: LastRunResult | null;
  tone?: "light" | "dark";
}) {
  const workout = parseRunWorkout(run);
  if (!workout) return null;
  const muted = tone === "dark" ? "text-zinc-400" : "text-muted-foreground";
  const totals = [
    workout.distanceKm ? `${String(workout.distanceKm).replace(".", ",")} km` : null,
    workout.durationMin ? `${workout.durationMin}'` : null,
    workout.pace ? formatPaceRange(workout.pace) : null,
  ].filter(Boolean);

  return (
    <div className={cn("px-5 py-4", tone === "dark" ? "border-t border-white/10" : "border-t border-border/50")}>
      <p className="flex items-center gap-2 text-sm font-semibold">
        <Footprints className={cn("h-4 w-4", tone === "dark" ? "text-run" : "text-run-strong")} aria-hidden />
        {RUN_KIND_LABELS[workout.kind]}
        {totals.length > 0 && <span className={cn("font-normal tabular-nums", muted)}>· {totals.join(" · ")}</span>}
      </p>
      {workout.segments.length > 0 && (
        <ol className={cn("mt-2 space-y-1 text-sm tabular-nums", muted)}>
          {workout.segments.map((segment, i) => (
            <li key={i}>{describeSegment(segment)}</li>
          ))}
        </ol>
      )}
      {workout.notes && <p className={cn("mt-2 text-xs", muted)}>{workout.notes}</p>}
      {lastRun && <LastRun result={lastRun} />}
    </div>
  );
}
