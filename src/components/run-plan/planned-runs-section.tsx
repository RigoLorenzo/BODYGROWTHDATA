"use client";

import Link from "next/link";
import { ChevronRight, Plus } from "lucide-react";
import { primaryActionClass } from "@/components/ui/primary-action";
import { StatusBadge } from "./planned-run-detail";
import { dayLabel, localDateKey, usePlannedRuns } from "./queries";

/**
 * Corsa › in cima: nuovo allenamento e quelli preparati (da fare e appena fatti).
 * `secondary`: senza corse registrate l'azione principale è registrarne una,
 * quindi pianificare resta un'azione di contorno.
 */
export function PlannedRunsSection({ secondary = false }: { secondary?: boolean }) {
  const { data } = usePlannedRuns();
  const today = localDateKey();
  const items = (data ?? []).filter((p) => p.date >= today || p.result).slice(-5);

  return (
    <section className="space-y-3">
      {secondary ? (
        <Link
          href="/run/plan"
          className="flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl text-sm font-semibold ring-1 ring-border active:bg-muted/50"
        >
          <Plus className="h-4 w-4" aria-hidden /> Pianifica un allenamento
        </Link>
      ) : (
        <Link href="/run/plan" className={primaryActionClass("brand")}>
          <Plus className="h-5 w-5" aria-hidden /> Pianifica un allenamento
        </Link>
      )}
      {items.length > 0 && (
        <ul className="divide-y divide-border/60 overflow-hidden rounded-3xl bg-card ring-1 ring-border/60">
          {items.map((p) => (
            <li key={p.id}>
              <Link href={`/run/plan/${p.id}`} className="flex items-center gap-3 px-4 py-3 active:bg-muted/50">
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-2 text-xs capitalize text-muted-foreground">
                    {dayLabel(p.date, today)} <StatusBadge planned={p} />
                  </p>
                  <p className="truncate text-sm font-semibold">{p.name}</p>
                </div>
                <ChevronRight className="h-4 w-4 text-muted-foreground" aria-hidden />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** Home: l'allenamento di corsa di oggi, se c'è */
export function TodayPlannedRun() {
  const { data } = usePlannedRuns();
  const today = localDateKey();
  const planned = data?.find((p) => p.date === today && !p.result) ?? data?.find((p) => p.date === today);
  if (!planned) return null;

  return (
    <Link href={`/run/plan/${planned.id}`} className="flex items-center gap-3 rounded-3xl bg-card p-4 ring-1 ring-border/60 active:bg-muted/50">
      <div className="min-w-0 flex-1">
        <p className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
          Corsa di oggi <StatusBadge planned={planned} />
        </p>
        <p className="mt-0.5 truncate font-semibold">{planned.name}</p>
        {!planned.result && <p className="text-xs text-muted-foreground">Tocca per inviarla all&apos;orologio</p>}
      </div>
      <ChevronRight className="h-5 w-5 text-muted-foreground" aria-hidden />
    </Link>
  );
}
