"use client";

import Link from "next/link";
import { SlidersHorizontal } from "lucide-react";
import type { ActivityItem } from "@/lib/insights";
import { SPORT_INFO, sportOf, sportTotals, type Sport, type SportItem } from "@/lib/sports";
import { cn } from "@/lib/utils";
import { SPORT_STYLE } from "@/components/sports/sport-style";
import { DiffBadge, diffTone, type CompareContext } from "./compare";
import { SPORT_METRICS } from "./sport-metrics";

/** Lo sport di un allenamento: dal server, o dedotto (risposte vecchie in cache) */
export const itemSport = (item: ActivityItem): Sport => item.sport ?? sportOf(item);

const toSportItems = (items: ActivityItem[], sport: Sport): SportItem[] =>
  items.filter((i) => itemSport(i) === sport).map((i) => ({ ...i, sport }));

function SportCard({
  sport,
  current,
  previous,
  ctx,
}: {
  sport: Sport;
  current: ActivityItem[];
  previous: ActivityItem[] | null;
  ctx: CompareContext | null;
}) {
  const { icon: Icon, tile } = SPORT_STYLE[sport];
  const now = sportTotals(toSportItems(current, sport));
  const before = previous ? sportTotals(toSportItems(previous, sport)) : null;
  const showDiffs = !!before && !!ctx && !ctx.early;

  return (
    <section className="rounded-2xl bg-muted/60 p-3.5" aria-label={SPORT_INFO[sport].label}>
      <header className="flex items-center gap-2.5">
        <span className={cn("flex h-8 w-8 shrink-0 items-center justify-center rounded-lg", tile)}>
          <Icon className="h-4 w-4" aria-hidden />
        </span>
        <h3 className="font-display text-lg font-bold uppercase tracking-wide">{SPORT_INFO[sport].label}</h3>
      </header>
      {now.sessions === 0 ? (
        <p className="mt-3 text-sm text-muted-foreground">Nessun allenamento in questo periodo.</p>
      ) : (
        <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-3">
          {SPORT_METRICS[sport].map((m) => {
            const value = m.value(now);
            const prev = before ? m.value(before) : 0;
            const tone = showDiffs ? diffTone(value, prev, { lowerIsBetter: m.lowerIsBetter, settling: ctx?.settling }) : null;
            const { value: text, unit } = m.display(value);
            return (
              <div key={m.label} className="min-w-0">
                <dt className="text-xs font-medium text-muted-foreground">{m.label}</dt>
                <dd className="truncate font-display text-2xl font-bold leading-tight tabular-nums">
                  {text}
                  {unit && <span className="ml-0.5 text-xs font-semibold opacity-60">{unit}</span>}
                </dd>
                <dd className="min-h-4 text-xs">{tone && <DiffBadge diff={value - prev} format={m.diff} tone={tone} />}</dd>
              </div>
            );
          })}
        </dl>
      )}
    </section>
  );
}

/**
 * Una scheda per ogni sport che pratichi, con i suoi numeri del periodo e
 * il confronto col periodo prima. Gli sport si scelgono nelle Impostazioni.
 */
export function SportCards({
  sports,
  current,
  previous,
  ctx,
  chosen,
}: {
  sports: Sport[];
  current: ActivityItem[];
  previous: ActivityItem[] | null;
  ctx: CompareContext | null;
  /** l'utente li ha scelti (altrimenti sono dedotti dagli allenamenti) */
  chosen: boolean;
}) {
  return (
    <div className="space-y-2">
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {sports.map((sport) => (
          <SportCard key={sport} sport={sport} current={current} previous={previous} ctx={ctx} />
        ))}
      </div>
      <Link
        href="/profile/settings/sport"
        className="flex h-10 items-center justify-center gap-1.5 rounded-xl text-xs font-medium text-muted-foreground active:bg-muted"
      >
        <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden />
        {chosen ? "Cambia i tuoi sport" : "Scegli i tuoi sport"}
      </Link>
    </div>
  );
}
