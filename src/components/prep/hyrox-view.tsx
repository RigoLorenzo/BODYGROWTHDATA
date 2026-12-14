"use client";

import { useState } from "react";
import Link from "next/link";
import { Check, Flag, Pencil, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { toast } from "@/hooks/use-toast";
import { usePrep, usePrepAction } from "@/hooks/use-prep";
import { useStartPlanDay } from "@/hooks/use-active-program";
import { WEEKDAY_LABELS, daysToRace } from "@/lib/prep";
import { PLAN_PATH } from "@/lib/routes";
import { ProgramDayCard } from "@/components/programs/program-day-card";
import { PlanSectionTabs } from "./plan-section-tabs";
import type { PrepDay, PrepResponse } from "@/types";

/** "2026-01-12" → "12/1" */
const shortDate = (day: string) => {
  const [, m, d] = day.split("-").map(Number);
  return `${d}/${m}`;
};

function DoneBadge({ on }: { on: string }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
      <Check className="h-3 w-3" aria-hidden /> Fatto {shortDate(on)}
    </span>
  );
}

function WeekdayBadge({ weekday }: { weekday?: number }) {
  if (!weekday) return null;
  return (
    <span className="inline-block rounded-full bg-muted px-2 py-0.5 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
      {WEEKDAY_LABELS[weekday]}
    </span>
  );
}

function RaceDate({ prep }: { prep: PrepResponse }) {
  const action = usePrepAction(prep.kind);
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(prep.raceDate ?? "");

  const save = () =>
    action.mutate(
      { action: "raceDate", raceDate: value || null },
      {
        onSuccess: () => setEditing(false),
        onError: () => toast({ title: "Errore", description: "Data non salvata", variant: "destructive" }),
      }
    );

  if (editing) {
    return (
      <div className="flex gap-2">
        <Input type="date" value={value} onChange={(e) => setValue(e.target.value)} className="h-11" aria-label="Data della gara" />
        <Button className="h-11" onClick={save} disabled={action.isPending}>
          Salva
        </Button>
      </div>
    );
  }

  const left = prep.raceDate ? daysToRace(prep.raceDate, prep.today) : null;
  // Settimane che restano alla gara contro settimane che restano al piano
  const planWeeksLeft = prep.program.durationWeeks - prep.week + 1;
  const raceWeeksLeft = left != null ? Math.ceil(left / 7) : null;
  const drift = raceWeeksLeft != null && left! >= 0 ? raceWeeksLeft - planWeeksLeft : 0;

  return (
    <button
      type="button"
      onClick={() => setEditing(true)}
      className="flex w-full items-center gap-3 rounded-2xl bg-muted/60 px-4 py-3 text-left active:scale-[0.99]"
    >
      <Flag className="h-5 w-5 shrink-0 text-muted-foreground" aria-hidden />
      <span className="min-w-0 flex-1">
        {left == null ? (
          <span className="text-sm font-semibold">Imposta la data della gara</span>
        ) : left > 0 ? (
          <span className="text-sm font-semibold">
            Gara tra {left} {left === 1 ? "giorno" : "giorni"} · {shortDate(prep.raceDate!)}
          </span>
        ) : left === 0 ? (
          <span className="text-sm font-semibold">Oggi è il giorno della gara</span>
        ) : (
          <span className="text-sm font-semibold">Gara del {shortDate(prep.raceDate!)} passata</span>
        )}
        {drift < -1 && (
          <span className="block text-xs text-muted-foreground">
            Mancano meno settimane di quelle del piano: salta le settimane di base e parti dalla costruzione.
          </span>
        )}
        {drift > 1 && (
          <span className="block text-xs text-muted-foreground">
            Hai {drift} settimane in più del piano: ripeti la base prima di partire con la costruzione.
          </span>
        )}
      </span>
    </button>
  );
}

function RestartButton({ kind }: { kind: string }) {
  const action = usePrepAction(kind);
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button variant="outline" className="h-12 flex-1">
          <RotateCcw className="mr-2 h-4 w-4" /> Ricomincia
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Ricominciare la preparazione?</AlertDialogTitle>
          <AlertDialogDescription>
            Si riparte dalla settimana 1. Gli allenamenti già fatti restano nello storico.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Annulla</AlertDialogCancel>
          <AlertDialogAction onClick={() => action.mutate({ action: "restart" })}>Ricomincia</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

/** Una settimana chiusa: riga per giorno, si apre per vedere i dettagli */
function WeekSummary({
  week,
  days,
  isCurrent,
  renderDay,
}: {
  week: number;
  days: PrepDay[];
  isCurrent: boolean;
  renderDay: (day: PrepDay) => React.ReactNode;
}) {
  const done = days.filter((d) => d.doneOn).length;
  return (
    <details className="group rounded-2xl border border-border/60 bg-card" open={isCurrent}>
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3">
        <span className="font-display text-base font-bold uppercase">Settimana {week}</span>
        <span className="text-xs tabular-nums text-muted-foreground">
          {done}/{days.length} fatti
        </span>
      </summary>
      <div className="space-y-3 border-t border-border/50 p-3">{days.map(renderDay)}</div>
    </details>
  );
}

function NoPrep() {
  return (
    <div className="rounded-3xl bg-muted/60 p-6 text-center">
      <p className="font-semibold">Nessuna preparazione Hyrox attiva</p>
      <p className="mt-1 text-sm text-muted-foreground">La scheda di palestra resta nella sezione Palestra.</p>
      <Link href={PLAN_PATH} className="mt-4 inline-flex h-11 items-center rounded-2xl bg-background px-4 text-sm font-semibold ring-1 ring-border">
        Torna al piano
      </Link>
    </div>
  );
}

/**
 * Sezione Hyrox del Piano: la preparazione affiancata alla scheda di
 * palestra. Avanza per conto suo: un doppio allenamento nello stesso giorno
 * fa avanzare sia il piano sia la preparazione.
 */
export function HyroxView() {
  const { data: prep, isPending } = usePrep("hyrox");
  const { startDay, isLoading: starting } = useStartPlanDay();

  if (isPending) {
    return (
      <div className="container mx-auto max-w-2xl space-y-4 p-4">
        <Skeleton className="h-40 rounded-3xl" />
        <Skeleton className="h-64 rounded-3xl" />
      </div>
    );
  }

  const perWeek = prep ? Math.max(1, prep.program.frequency) : 1;
  const weeks = prep
    ? Array.from({ length: Math.ceil(prep.days.length / perWeek) }, (_, w) => prep.days.slice(w * perWeek, (w + 1) * perWeek))
    : [];
  const doneCount = prep?.days.filter((d) => d.doneOn).length ?? 0;

  const renderDay = (day: PrepDay) => (
    <ProgramDayCard
      key={day.id}
      day={day}
      index={day.dayIndex}
      isNext={day.dayIndex === prep?.nextDayIndex}
      onStart={() => startDay(day)}
      starting={starting}
      badge={day.doneOn ? <DoneBadge on={day.doneOn} /> : <WeekdayBadge weekday={prep?.weekdays[day.dayIndex % perWeek]} />}
    />
  );

  return (
    <div className="container mx-auto max-w-2xl space-y-4 p-4 pb-8">
      <PlanSectionTabs current="hyrox" />

      {!prep ? (
        <NoPrep />
      ) : (
        <>
          <header className="pt-1">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">
              {prep.completed
                ? "Preparazione completata"
                : `Settimana ${prep.week} di ${prep.program.durationWeeks}${prep.phase ? ` · ${prep.phase.name}${prep.phase.deload && prep.week < 12 ? " (scarico)" : ""}` : ""}`}
            </p>
            <h1 className="mt-1 font-display text-4xl font-extrabold uppercase leading-[0.95]">{prep.program.name}</h1>
            {prep.program.description && <p className="mt-2 text-sm text-muted-foreground">{prep.program.description}</p>}

            <div className="mt-4 h-2 overflow-hidden rounded-full bg-muted" aria-hidden>
              <div className="h-full rounded-full bg-brand" style={{ width: `${(doneCount / Math.max(1, prep.days.length)) * 100}%` }} />
            </div>
            <p className="mt-1.5 text-xs tabular-nums text-muted-foreground">
              {doneCount} di {prep.days.length} sedute fatte
            </p>

            <div className="mt-4">
              <RaceDate prep={prep} />
            </div>

            <div className="mt-3 flex gap-2">
              <Button asChild className="h-12 flex-1 font-semibold">
                <Link href={`/programs/${prep.programId}/edit`}>
                  <Pencil className="mr-2 h-4 w-4" /> Modifica
                </Link>
              </Button>
              <RestartButton kind={prep.kind} />
            </div>
          </header>

          <p className="rounded-2xl bg-muted/40 px-4 py-3 text-xs text-muted-foreground">
            Doppio allenamento? Avvia ogni seduta dalla sua sezione: quella di palestra fa avanzare la scheda, questa la
            preparazione. Le corse dall&apos;orologio si segnano da sole sul giorno di corsa previsto.
          </p>

          {weeks.map((days, w) => (
            <WeekSummary
              key={w}
              week={w + 1}
              days={days}
              isCurrent={!prep.completed && w + 1 === prep.week}
              renderDay={renderDay}
            />
          ))}
        </>
      )}
    </div>
  );
}

