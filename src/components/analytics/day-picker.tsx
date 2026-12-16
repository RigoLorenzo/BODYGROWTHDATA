"use client";

import { useMemo, useState } from "react";
import { addDays, addMonths, format, isSameDay, startOfDay, startOfMonth, startOfWeek } from "date-fns";
import { it } from "date-fns/locale";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

const WEEKDAY_INITIALS = ["L", "M", "M", "G", "V", "S", "D"];

/** Allenamenti per giorno (chiave yyyy-MM-dd) */
function countByDay(items: { startedAt: Date }[]) {
  const map = new Map<string, number>();
  for (const i of items) {
    const key = format(i.startedAt, "yyyy-MM-dd");
    map.set(key, (map.get(key) ?? 0) + 1);
  }
  return map;
}

/** Le settimane (da lunedì) che coprono il mese */
function monthGrid(month: Date): Date[] {
  const start = startOfWeek(month, { weekStartsOn: 1 });
  const next = addMonths(month, 1);
  const days: Date[] = [];
  for (let d = start; d < next || days.length % 7 !== 0; d = addDays(d, 1)) days.push(d);
  return days;
}

/**
 * Scelta del giorno: un mese alla volta, i giorni con allenamenti segnati.
 * Si va indietro fino al primo allenamento, avanti fino a oggi.
 */
export function DayPickerDialog({
  open,
  onOpenChange,
  anchor,
  now,
  first,
  items,
  onSelect,
  noun = "allenamenti",
  hint = "I giorni segnati hanno almeno un allenamento.",
}: {
  /** Cosa segnano i giorni (es. "notti registrate") */
  noun?: string;
  hint?: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  anchor: Date;
  now: Date;
  first: Date | null;
  items: { startedAt: Date }[];
  onSelect: (day: Date) => void;
}) {
  const [month, setMonth] = useState(() => startOfMonth(anchor));
  const counts = useMemo(() => countByDay(items), [items]);
  const firstMonth = startOfMonth(first ?? now);
  const today = startOfDay(now);

  return (
    <Dialog
      open={open}
      onOpenChange={(value) => {
        if (value) setMonth(startOfMonth(anchor));
        onOpenChange(value);
      }}
    >
      <DialogContent className="max-w-sm gap-4 rounded-3xl p-5">
        <div>
          <DialogTitle className="font-display text-2xl font-bold uppercase tracking-wide">Scegli il giorno</DialogTitle>
          <DialogDescription className="text-xs">{hint}</DialogDescription>
        </div>

        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={() => setMonth((m) => addMonths(m, -1))}
            disabled={month <= firstMonth}
            aria-label="Mese precedente"
            className="flex h-11 w-11 items-center justify-center rounded-full bg-muted active:scale-90 disabled:opacity-30"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
          <p className="font-display text-2xl font-extrabold uppercase" aria-live="polite">
            {format(month, "MMMM yyyy", { locale: it })}
          </p>
          <button
            type="button"
            onClick={() => setMonth((m) => addMonths(m, 1))}
            disabled={month >= startOfMonth(now)}
            aria-label="Mese successivo"
            className="flex h-11 w-11 items-center justify-center rounded-full bg-muted active:scale-90 disabled:opacity-30"
          >
            <ChevronRight className="h-5 w-5" />
          </button>
        </div>

        <div className="grid grid-cols-7 gap-1 text-center" role="grid" aria-label={format(month, "MMMM yyyy", { locale: it })}>
          {WEEKDAY_INITIALS.map((d, i) => (
            <span key={i} className="pb-1 text-[11px] font-semibold text-muted-foreground" aria-hidden>
              {d}
            </span>
          ))}
          {monthGrid(month).map((day) => {
            const outside = day.getMonth() !== month.getMonth();
            if (outside) return <span key={day.toISOString()} aria-hidden />;
            const count = counts.get(format(day, "yyyy-MM-dd")) ?? 0;
            const disabled = day > today;
            const selected = isSameDay(day, anchor);
            const isToday = isSameDay(day, today);
            return (
              <button
                key={day.toISOString()}
                type="button"
                disabled={disabled}
                onClick={() => {
                  onSelect(day);
                  onOpenChange(false);
                }}
                aria-pressed={selected}
                aria-label={`${format(day, "EEEE d MMMM", { locale: it })}: ${count} ${noun}`}
                className={cn(
                  "relative flex aspect-square flex-col items-center justify-center rounded-xl text-sm font-semibold tabular-nums transition active:scale-95 disabled:opacity-30",
                  count > 0 ? "bg-brand/25" : "bg-muted/50",
                  selected && "bg-foreground text-background",
                  isToday && !selected && "ring-2 ring-foreground/60"
                )}
              >
                {day.getDate()}
                {count > 0 && (
                  <span
                    className={cn("absolute bottom-1 h-1 w-1 rounded-full", selected ? "bg-background" : "bg-foreground")}
                    aria-hidden
                  />
                )}
              </button>
            );
          })}
        </div>
      </DialogContent>
    </Dialog>
  );
}
