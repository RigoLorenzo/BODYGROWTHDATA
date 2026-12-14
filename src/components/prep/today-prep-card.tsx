"use client";

import Link from "next/link";
import { Check, ChevronRight, Play } from "lucide-react";
import { usePrep } from "@/hooks/use-prep";
import { useStartPlanDay } from "@/hooks/use-active-program";
import { splitDayName } from "@/lib/plan-format";
import { summarizeRunWorkout, parseRunWorkout } from "@/lib/run-workout";
import { PREP_PATH } from "@/lib/routes";

/**
 * Home: prossima seduta Hyrox, accanto all'allenamento di palestra del
 * giorno. Se oggi una seduta Hyrox è già fatta lo dice, così con il doppio
 * allenamento si vede che sono state registrate tutte e due.
 */
export function TodayPrepCard() {
  const { data: prep } = usePrep("hyrox");
  const { startDay, isLoading } = useStartPlanDay();
  if (!prep || prep.completed || prep.nextDayIndex == null) return null;

  const day = prep.days[prep.nextDayIndex];
  const { code, title } = splitDayName(day.name, day.dayIndex);
  const doneToday = prep.days.find((d) => d.doneOn === prep.today);
  const run = parseRunWorkout(day.run);
  const detail = day.exercises.length > 0 ? `${day.exercises.length} esercizi${run ? " · con corsa" : ""}` : run ? summarizeRunWorkout(run) : "";

  return (
    <div className="flex items-center gap-3 rounded-3xl bg-card p-4 ring-1 ring-border/60">
      <Link href={PREP_PATH} className="min-w-0 flex-1">
        <p className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
          Hyrox · Settimana {prep.week}
          {doneToday && (
            <span className="inline-flex items-center gap-0.5 text-brand-strong">
              <Check className="h-3 w-3" aria-hidden /> {splitDayName(doneToday.name, doneToday.dayIndex).code} fatto oggi
            </span>
          )}
        </p>
        <p className="mt-0.5 truncate font-semibold">
          {code} · {title}
        </p>
        {detail && <p className="truncate text-xs text-muted-foreground">{detail}</p>}
      </Link>
      {day.exercises.length > 0 ? (
        <button
          type="button"
          onClick={() => startDay(day)}
          disabled={isLoading}
          aria-label={`Allena ${code}`}
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-foreground text-background active:scale-95 disabled:opacity-50"
        >
          <Play className="h-4 w-4" aria-hidden />
        </button>
      ) : (
        <ChevronRight className="h-5 w-5 text-muted-foreground" aria-hidden />
      )}
    </div>
  );
}
