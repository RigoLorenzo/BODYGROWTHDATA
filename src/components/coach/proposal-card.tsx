"use client";

import { useState } from "react";
import Link from "next/link";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  Check,
  ChevronDown,
  ClipboardList,
  Footprints,
  Loader2,
  Minus,
  PenLine,
  Plus,
} from "lucide-react";
import { toast } from "@/hooks/use-toast";
import { PLAN_PATH } from "@/lib/routes";
import { cn } from "@/lib/utils";
import type {
  ProposalChange,
  ProposalChangeItem,
  ProposalDay,
  ProposalExercise,
  ProposalView,
} from "@/lib/coach/types";

const reps = (ex: ProposalExercise) =>
  ex.repsMin === ex.repsMax ? `${ex.repsMin}` : `${ex.repsMin}-${ex.repsMax}`;

const rest = (seconds: number) => {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return m === 0
    ? `${s}"`
    : s === 0
      ? `${m}'`
      : `${m}'${String(s).padStart(2, "0")}"`;
};

const ITEM_ICON = { added: Plus, removed: Minus, changed: PenLine } as const;
const ITEM_TONE = {
  added: "text-success",
  removed: "text-destructive-strong",
  changed: "text-muted-foreground",
} as const;
const DAY_STATUS = {
  added: "Giorno nuovo",
  removed: "Giorno tolto",
  changed: "Modificato",
} as const;

function ChangeItem({ item }: { item: ProposalChangeItem }) {
  const Icon = ITEM_ICON[item.kind];
  return (
    <li className="flex gap-2 text-sm">
      <Icon
        className={cn("mt-0.5 h-4 w-4 shrink-0", ITEM_TONE[item.kind])}
        aria-label={
          item.kind === "added"
            ? "Aggiunto"
            : item.kind === "removed"
              ? "Tolto"
              : "Cambiato"
        }
      />
      <span
        className={cn(
          item.kind === "removed" && "text-muted-foreground line-through",
        )}
      >
        {item.text}
      </span>
    </li>
  );
}

/** Differenze rispetto al piano attivo, giorno per giorno */
function ChangeList({ changes }: { changes: ProposalChange[] }) {
  return (
    <ul className="divide-y divide-border/40 border-t border-border/60">
      {changes.map((change, index) => (
        <li key={`${change.day}-${index}`} className="space-y-2 px-4 py-3">
          <p className="flex items-center justify-between gap-3">
            <span className="font-semibold">{change.day}</span>
            <span className="text-xs text-muted-foreground">
              {DAY_STATUS[change.status]}
            </span>
          </p>
          {change.items.length > 0 && (
            <ul className="space-y-1.5">
              {change.items.map((item, i) => (
                <ChangeItem key={i} item={item} />
              ))}
            </ul>
          )}
        </li>
      ))}
    </ul>
  );
}

function DayContent({ day }: { day: ProposalDay }) {
  return (
    <div className="space-y-2 px-4 pb-4">
      {day.run && (
        <div className="rounded-2xl bg-muted/60 p-3 text-sm">
          <p className="flex items-center gap-2 font-medium">
            <Footprints className="h-4 w-4 text-run-strong" aria-hidden />{" "}
            {day.run}
          </p>
          {day.runDetails.length > 0 && (
            <ul className="mt-1 space-y-0.5 text-xs text-muted-foreground">
              {day.runDetails.map((d, i) => (
                <li key={i}>{d}</li>
              ))}
            </ul>
          )}
        </div>
      )}
      <ol className="space-y-2">
        {day.exercises.map((ex, i) => (
          <li key={`${ex.name}-${i}`} className="text-sm">
            <span className="font-medium">{ex.name}</span>
            <span className="text-muted-foreground">
              {" "}
              · {ex.sets}×{reps(ex)}
              {ex.rpe ? ` · RPE ${ex.rpe}` : ""} · recupero{" "}
              {rest(ex.restSeconds)}
            </span>
            {ex.notes && (
              <p className="text-xs text-muted-foreground">{ex.notes}</p>
            )}
          </li>
        ))}
      </ol>
    </div>
  );
}

const dayCount = (day: ProposalDay) =>
  day.exercises.length === 0
    ? "Corsa"
    : `${day.exercises.length} esercizi${day.run ? " + corsa" : ""}`;

interface Props {
  proposal: ProposalView;
  onChange: (proposal: ProposalView) => void;
}

/**
 * Anteprima di una proposta del Coach: un piano nuovo (diventa attivo solo
 * con "Applica") o le modifiche al piano attivo, mostrate come differenze.
 */
export function ProposalCard({ proposal, onChange }: Props) {
  const queryClient = useQueryClient();
  const isUpdate = proposal.kind === "update";
  const [open, setOpen] = useState<number | null>(isUpdate ? null : 0);
  const [showPlan, setShowPlan] = useState(!isUpdate);

  const act = useMutation({
    mutationFn: async (action: "apply" | "reject") => {
      const res = await fetch(`/api/coach/proposals/${proposal.id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      const body = (await res.json().catch(() => null)) as {
        error?: string;
        programId?: string;
        status?: string;
      } | null;
      if (res.status === 409 && body?.status === "rejected") {
        onChange({ ...proposal, status: "rejected" });
      }
      if (!res.ok) throw new Error(body?.error ?? "Operazione non riuscita");
      return { action, programId: body?.programId ?? null };
    },
    onSuccess: ({ action, programId }) => {
      onChange({
        ...proposal,
        status: action === "apply" ? "applied" : "rejected",
        programId,
      });
      if (action === "apply") {
        queryClient.invalidateQueries({ queryKey: ["programs"] });
        toast(
          isUpdate
            ? {
                title: "Piano aggiornato",
                description: "Le modifiche valgono dalla prossima seduta.",
              }
            : {
                title: "Piano attivato",
                description: `${proposal.name} è il tuo nuovo piano.`,
              },
        );
      }
    },
    onError: (error) =>
      toast({
        title: "Errore",
        description: error.message,
        variant: "destructive",
      }),
  });

  return (
    <div className="mt-3 overflow-hidden rounded-3xl border border-border/60 bg-card">
      <div className="space-y-2 p-4">
        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          <ClipboardList className="h-4 w-4" aria-hidden />{" "}
          {isUpdate ? "Modifica al piano" : "Proposta di piano"}
        </div>
        <h3 className="font-display text-2xl font-bold uppercase leading-tight">
          {proposal.name}
        </h3>
        <p className="text-sm text-muted-foreground">
          {proposal.frequency} giorni a settimana · {proposal.durationWeeks}{" "}
          settimane
        </p>
        {proposal.description && (
          <p className="text-sm">{proposal.description}</p>
        )}
        <p className="text-sm leading-relaxed">{proposal.rationale}</p>
        {isUpdate && proposal.fromWeek && proposal.status === "pending" && (
          <p className="rounded-2xl bg-muted/60 px-3 py-2 text-sm font-medium">
            Da applicare quando inizi la settimana {proposal.fromWeek}: fino ad
            allora continua con il piano attuale.
          </p>
        )}
      </div>

      {isUpdate && <ChangeList changes={proposal.changes} />}

      {isUpdate && (
        <button
          type="button"
          onClick={() => setShowPlan((v) => !v)}
          aria-expanded={showPlan}
          className="flex min-h-11 w-full items-center justify-between border-t border-border/60 px-4 text-sm font-medium text-muted-foreground"
        >
          {showPlan
            ? "Nascondi il piano completo"
            : "Vedi il piano completo dopo le modifiche"}
          <ChevronDown
            className={cn(
              "h-4 w-4 transition-transform",
              showPlan && "rotate-180",
            )}
            aria-hidden
          />
        </button>
      )}

      {showPlan && (
        <ul className="border-t border-border/60">
          {proposal.days.map((day, index) => (
            <li
              key={`${day.name}-${index}`}
              className="border-b border-border/40 last:border-b-0"
            >
              <button
                type="button"
                onClick={() => setOpen(open === index ? null : index)}
                aria-expanded={open === index}
                className="flex min-h-12 w-full items-center justify-between gap-3 px-4 py-2 text-left"
              >
                <span className="font-semibold">{day.name}</span>
                <span className="flex items-center gap-2 text-xs text-muted-foreground">
                  {dayCount(day)}
                  <ChevronDown
                    className={cn(
                      "h-4 w-4 transition-transform",
                      open === index && "rotate-180",
                    )}
                    aria-hidden
                  />
                </span>
              </button>
              {open === index && <DayContent day={day} />}
            </li>
          ))}
        </ul>
      )}

      {proposal.warnings.length > 0 && proposal.status === "pending" && (
        <div className="flex gap-2 border-t border-border/60 bg-amber-500/10 px-4 py-3 text-xs">
          <AlertTriangle
            className="h-4 w-4 shrink-0 text-amber-500"
            aria-hidden
          />
          <ul className="space-y-1">
            {proposal.warnings.map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
        </div>
      )}

      <div className="border-t border-border/60 p-4">
        {proposal.status === "pending" && (
          <div className="flex flex-col gap-2">
            <button
              type="button"
              onClick={() => act.mutate("apply")}
              disabled={act.isPending}
              className="flex h-12 items-center justify-center gap-2 rounded-2xl bg-foreground text-sm font-semibold text-background disabled:opacity-50 active:scale-[0.98]"
            >
              {act.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
              ) : (
                <Check className="h-4 w-4" aria-hidden />
              )}
              {isUpdate ? "Applica le modifiche" : "Applica e attiva il piano"}
            </button>
            <button
              type="button"
              onClick={() => act.mutate("reject")}
              disabled={act.isPending}
              className="h-11 rounded-2xl text-sm font-medium text-muted-foreground active:bg-muted"
            >
              Scarta
            </button>
          </div>
        )}
        {proposal.status === "applied" && (
          <div className="flex items-center justify-between gap-3">
            <span className="flex items-center gap-2 text-sm font-semibold text-success">
              <Check className="h-4 w-4" aria-hidden />{" "}
              {isUpdate ? "Modifiche applicate" : "Piano attivo"}
            </span>
            <Link
              href={PLAN_PATH}
              className="text-sm font-semibold text-primary"
            >
              Vai al piano
            </Link>
          </div>
        )}
        {proposal.status === "rejected" && (
          <p className="text-sm text-muted-foreground">Proposta scartata.</p>
        )}
      </div>
    </div>
  );
}
