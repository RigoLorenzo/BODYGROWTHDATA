"use client";

import { useMemo, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { format, isValid, parse, startOfMonth, startOfYear } from "date-fns";
import { it } from "date-fns/locale";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { periodStart, periodWindow, type Period } from "@/lib/insights";

/** Periodi di base; il Riepilogo aggiunge il singolo giorno */
export const BASE_PERIODS: readonly Period[] = ["week", "month", "year", "all"];
export const PERIODS_WITH_DAY: readonly Period[] = ["day", ...BASE_PERIODS];
const DEFAULT_PERIOD: Period = "month";

/**
 * Periodo del Riepilogo nell'URL (?periodo=settimana…&del=2026-10-01): aprendo
 * un allenamento e tornando indietro resta il mese che stavi guardando.
 * Senza parametri: il mese in corso, uguale in tutte le schede di Fitness.
 */
export function usePeriodSelection(
  now: Date,
  defaultPeriod: Period | null = DEFAULT_PERIOD,
  /** periodi che la pagina sa mostrare: gli altri (es. il giorno aperto nel Riepilogo) tornano al default */
  periods: readonly Period[] = BASE_PERIODS
) {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();

  const requested = params.get("periodo") as Period | null;
  // defaultPeriod null: il periodo resta sempre scritto nell'URL (senza parametro la pagina mostra altro, es. "oggi")
  const period = requested && periods.includes(requested) ? requested : (defaultPeriod ?? DEFAULT_PERIOD);
  const parsed = params.get("del") ? parse(params.get("del")!, "yyyy-MM-dd", now) : null;
  // Mai oltre il periodo in corso
  const anchor = parsed && isValid(parsed) && parsed <= now ? parsed : now;

  const update = (next: Period, nextAnchor: Date) => {
    const query = new URLSearchParams(params);
    if (next === defaultPeriod) query.delete("periodo");
    else query.set("periodo", next);
    const current = next === "all" || periodWindow(next, nextAnchor, now).isCurrent;
    if (current) query.delete("del");
    else query.set("del", format(periodStart(next as Exclude<Period, "all">, nextAnchor), "yyyy-MM-dd"));
    const qs = query.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  };

  return {
    period,
    anchor,
    // Cambiando tipo di periodo si resta sulla stessa data (ottobre → la sua settimana, il suo anno)
    setPeriod: (next: Period) => update(next, anchor),
    setAnchor: (next: Date) => update(period, next),
    /** Tipo di periodo e data insieme (es. tocco su un mese da un'altra vista) */
    select: (next: Period, nextAnchor: Date) => update(next, nextAnchor),
  };
}

/** Quanti elementi (allenamenti, notti…) in ogni mese (chiave yyyy-MM) */
function sessionsByMonth(items: { startedAt: Date }[]) {
  const map = new Map<string, number>();
  for (const i of items) {
    const key = format(i.startedAt, "yyyy-MM");
    map.set(key, (map.get(key) ?? 0) + 1);
  }
  return map;
}

/** Più sedute, più intenso il colore: quattro livelli rispetto al mese migliore dell'anno */
function intensity(sessions: number, max: number) {
  if (!sessions) return "bg-muted/60 text-muted-foreground";
  const r = sessions / Math.max(1, max);
  if (r > 0.75) return "bg-brand text-brand-foreground";
  if (r > 0.5) return "bg-brand/70 text-brand-foreground";
  if (r > 0.25) return "bg-brand/40";
  return "bg-brand/20";
}

interface PickerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  period: "month" | "year";
  anchor: Date;
  now: Date;
  first: Date | null;
  items: { startedAt: Date }[];
  onSelect: (anchor: Date) => void;
  /** Cosa contano i colori: di base gli allenamenti */
  counting?: PickerCounting;
}

export interface PickerCounting {
  /** "allenamenti" */
  noun: string;
  /** "allen." sotto gli anni */
  short: string;
  /** "Più è acceso, più ti sei allenato." */
  hint: string;
  /** Nella scelta del giorno: "I giorni segnati hanno …" */
  dayHint?: string;
}

const TRAINING: PickerCounting = { noun: "allenamenti", short: "allen.", hint: "Più è acceso, più ti sei allenato." };

/**
 * Scelta rapida del mese: un anno alla volta, ogni mese colorato in base a
 * quanto ti sei allenato. In modalità anno, gli anni con i loro totali.
 */
export function PeriodPickerDialog({ open, onOpenChange, period, anchor, now, first, items, onSelect, counting = TRAINING }: PickerProps) {
  const [year, setYear] = useState(() => anchor.getFullYear());
  const counts = useMemo(() => sessionsByMonth(items), [items]);
  const firstMonth = first ? startOfMonth(first) : startOfMonth(now);
  const firstYear = firstMonth.getFullYear();
  const choose = (date: Date) => {
    onSelect(date);
    onOpenChange(false);
  };

  const months = Array.from({ length: 12 }, (_, m) => new Date(year, m, 1));
  const monthCount = (d: Date) => counts.get(format(d, "yyyy-MM")) ?? 0;
  const maxInYear = Math.max(0, ...months.map(monthCount));
  const years = Array.from({ length: now.getFullYear() - firstYear + 1 }, (_, i) => now.getFullYear() - i);
  const yearCount = (y: number) =>
    Array.from({ length: 12 }, (_, m) => counts.get(format(new Date(y, m, 1), "yyyy-MM")) ?? 0).reduce((s, v) => s + v, 0);

  return (
    <Dialog
      open={open}
      onOpenChange={(value) => {
        if (value) setYear(anchor.getFullYear());
        onOpenChange(value);
      }}
    >
      <DialogContent className="max-w-sm gap-4 rounded-3xl p-5">
        <div>
          <DialogTitle className="font-display text-2xl font-bold uppercase tracking-wide">
            {period === "month" ? "Scegli il mese" : "Scegli l'anno"}
          </DialogTitle>
          <DialogDescription className="text-xs">{counting.hint}</DialogDescription>
        </div>

        {period === "month" ? (
          <>
            <div className="flex items-center justify-between">
              <button
                type="button"
                onClick={() => setYear((y) => y - 1)}
                disabled={year <= firstYear}
                aria-label="Anno precedente"
                className="flex h-11 w-11 items-center justify-center rounded-full bg-muted active:scale-90 disabled:opacity-30"
              >
                <ChevronLeft className="h-5 w-5" />
              </button>
              <p className="font-display text-3xl font-extrabold tabular-nums" aria-live="polite">
                {year}
              </p>
              <button
                type="button"
                onClick={() => setYear((y) => y + 1)}
                disabled={year >= now.getFullYear()}
                aria-label="Anno successivo"
                className="flex h-11 w-11 items-center justify-center rounded-full bg-muted active:scale-90 disabled:opacity-30"
              >
                <ChevronRight className="h-5 w-5" />
              </button>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {months.map((month) => {
                const count = monthCount(month);
                const disabled = month > now || month < firstMonth;
                const selected = format(month, "yyyy-MM") === format(anchor, "yyyy-MM");
                const isNow = format(month, "yyyy-MM") === format(now, "yyyy-MM");
                return (
                  <button
                    key={month.toISOString()}
                    type="button"
                    disabled={disabled}
                    onClick={() => choose(month)}
                    aria-pressed={selected}
                    aria-label={`${format(month, "MMMM yyyy", { locale: it })}: ${count} ${counting.noun}`}
                    className={cn(
                      "relative flex h-[68px] flex-col items-center justify-center rounded-2xl transition active:scale-95 disabled:opacity-30",
                      intensity(count, maxInYear),
                      selected && "ring-2 ring-foreground ring-offset-2 ring-offset-background"
                    )}
                  >
                    <span className="font-display text-lg font-bold uppercase leading-none">
                      {format(month, "MMM", { locale: it })}
                    </span>
                    <span className="mt-1 text-[11px] font-semibold tabular-nums opacity-80">{disabled ? "—" : count}</span>
                    {isNow && <span className="absolute right-2 top-2 h-1.5 w-1.5 rounded-full bg-foreground" aria-hidden />}
                  </button>
                );
              })}
            </div>
          </>
        ) : (
          <div className="grid grid-cols-3 gap-2">
            {years.map((y) => {
              const selected = y === anchor.getFullYear();
              return (
                <button
                  key={y}
                  type="button"
                  onClick={() => choose(startOfYear(new Date(y, 0, 1)))}
                  aria-pressed={selected}
                  className={cn(
                    "flex h-[68px] flex-col items-center justify-center rounded-2xl bg-muted/60 active:scale-95",
                    selected && "bg-brand text-brand-foreground"
                  )}
                >
                  <span className="font-display text-xl font-bold tabular-nums">{y}</span>
                  <span className="text-[11px] font-semibold tabular-nums opacity-70">{yearCount(y)} {counting.short}</span>
                </button>
              );
            })}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

export const PERIOD_OPTIONS: readonly { value: Period; label: string }[] = [
  { value: "week", label: "Settimana" },
  { value: "month", label: "Mese" },
  { value: "year", label: "Anno" },
  { value: "all", label: "Sempre" },
];

/** Il Riepilogo: anche il singolo giorno */
export const PERIOD_OPTIONS_WITH_DAY: readonly { value: Period; label: string }[] = [
  { value: "day", label: "Giorno" },
  ...PERIOD_OPTIONS,
];
