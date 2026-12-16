"use client";

import { useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { Check, ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import { periodLabel, periodStart, periodWindow, shiftPeriod, type Period } from "@/lib/insights";
import { cn } from "@/lib/utils";
import { PERIOD_OPTIONS, PeriodPickerDialog, type PickerCounting } from "./period-picker";
import { DayPickerDialog } from "./day-picker";
import { Segmented } from "./ui";

export interface PeriodSelection {
  period: Period;
  anchor: Date;
  setPeriod: (p: Period) => void;
  setAnchor: (d: Date) => void;
  select: (p: Period, d: Date) => void;
}

export const firstActivity = (items: { startedAt: Date }[]) =>
  items.reduce<Date | null>((min, i) => (!min || i.startedAt < min ? i.startedAt : min), null);

/** Valore della scelta in più nel selettore */
const LEADING = "__leading";

/** Barra fissa in cima mentre si scorre */
const STICKY =
  "sticky top-0 z-30 -mx-4 border-b border-border/60 bg-background/95 px-4 backdrop-blur supports-[backdrop-filter]:bg-background/80";

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Si può andare indietro finché c'è qualcosa da vedere, avanti fino a oggi */
function limits(period: Period, anchor: Date, now: Date, first: Date | null) {
  if (period === "all") return { back: false, forward: false, isCurrent: true };
  const span = periodWindow(period, anchor, now);
  return { back: !!first && span.from! > periodStart(period, first), forward: !span.isCurrent, isCurrent: span.isCurrent };
}

/**
 * Il filtro di tutta la pagina, sempre in vista mentre scorri: tipo di
 * periodo e quale periodo. Toccando il nome si sceglie il mese (o l'anno).
 */
export function PeriodBar({
  selection,
  now,
  first,
  pickerItems,
  counting,
  leading,
  options = PERIOD_OPTIONS,
  variant = "segmented",
  embedded = false,
}: {
  selection: PeriodSelection;
  now: Date;
  first: Date | null;
  /** colorano i mesi nel selettore */
  pickerItems: { startedAt: Date }[];
  counting?: PickerCounting;
  /** Una scelta in più prima dei periodi (es. "Oggi"): attiva, nasconde la navigazione */
  leading?: { label: string; active: boolean; onSelect: () => void };
  /** Periodi tra cui scegliere (il Riepilogo aggiunge il giorno) */
  options?: readonly { value: Period; label: string }[];
  /**
   * "segmented" (base): barra fissa con i periodi in fila sopra la data.
   * "menu": una riga sola, la data a sinistra e il tipo di periodo in un menu.
   */
  variant?: "segmented" | "menu";
  /** Dentro una testata già fissa (Benessere): senza fondo né bordo propri */
  embedded?: boolean;
}) {
  const { period, anchor, setPeriod, setAnchor } = selection;
  const [pickerOpen, setPickerOpen] = useState(false);
  const { back, forward, isCurrent } = limits(period, anchor, now, first);
  const pickable = period === "day" || period === "month" || period === "year";
  const arrow =
    "flex h-10 w-10 shrink-0 items-center justify-center rounded-full transition active:scale-90 active:bg-muted disabled:opacity-20";

  const pickers = (
    <>
      {period === "day" && (
        <DayPickerDialog
          open={pickerOpen}
          onOpenChange={setPickerOpen}
          anchor={anchor}
          now={now}
          first={first}
          items={pickerItems}
          onSelect={setAnchor}
          noun={counting?.noun}
          hint={counting?.dayHint}
        />
      )}
      {(period === "month" || period === "year") && (
        <PeriodPickerDialog
          open={pickerOpen}
          onOpenChange={setPickerOpen}
          period={period}
          anchor={anchor}
          now={now}
          first={first}
          items={pickerItems}
          onSelect={setAnchor}
          counting={counting}
        />
      )}
    </>
  );

  if (variant === "menu") {
    const step = (direction: number) => setAnchor(shiftPeriod(period as Exclude<Period, "all">, anchor, direction));
    const small = "flex h-10 w-8 shrink-0 items-center justify-center rounded-full transition active:scale-90 active:bg-muted disabled:opacity-20";
    return (
      <div className={cn("flex items-center gap-1 py-1.5", !embedded && STICKY)}>
        {period !== "all" && (
          <button type="button" onClick={() => step(-1)} disabled={!back} aria-label="Periodo precedente" className={cn(small, "-ml-2")}>
            <ChevronLeft className="h-5 w-5" />
          </button>
        )}
        <button
          type="button"
          onClick={pickable ? () => setPickerOpen(true) : undefined}
          disabled={!pickable}
          aria-haspopup={pickable ? "dialog" : undefined}
          className="flex h-10 min-w-0 items-center gap-1 rounded-full px-1 font-display text-xl font-bold uppercase tracking-wide active:opacity-60 disabled:active:opacity-100"
        >
          <span className="truncate">{capitalize(periodLabel(period, anchor, now))}</span>
          {pickable && <ChevronDown className="h-4 w-4 shrink-0 opacity-40" aria-hidden />}
        </button>
        {period !== "all" && (
          <button type="button" onClick={() => step(1)} disabled={!forward} aria-label="Periodo successivo" className={small}>
            <ChevronRight className="h-5 w-5" />
          </button>
        )}
        <div className="ml-auto flex shrink-0 items-center gap-2">
          {!isCurrent && (
            <button
              type="button"
              onClick={() => setAnchor(now)}
              className="h-8 rounded-full bg-foreground px-3 text-[11px] font-bold uppercase tracking-wide text-background active:scale-95"
            >
              Oggi
            </button>
          )}
          <PeriodMenu value={period} options={options} onChange={setPeriod} />
        </div>
        {pickers}
      </div>
    );
  }

  return (
    <div className={cn(STICKY, "pb-1.5 pt-2")}>
      {leading ? (
        <Segmented
          value={leading.active ? LEADING : period}
          options={[{ value: LEADING, label: leading.label }, ...options]}
          onChange={(value) => (value === LEADING ? leading.onSelect() : setPeriod(value as Period))}
          size="sm"
        />
      ) : (
        // Con una sola scelta (es. solo il giorno) resta la navigazione
        options.length > 1 && <Segmented value={period} options={options} onChange={setPeriod} size="sm" />
      )}
      {!leading?.active && (
        <div className="mt-1 flex items-center">
          <button
            type="button"
            onClick={() => setAnchor(shiftPeriod(period as Exclude<Period, "all">, anchor, -1))}
            disabled={!back}
            aria-label="Periodo precedente"
            className={cn(arrow, period === "all" && "invisible")}
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
          <div className="flex min-w-0 flex-1 items-center justify-center gap-2">
            <button
              type="button"
              onClick={pickable ? () => setPickerOpen(true) : undefined}
              disabled={!pickable}
              aria-haspopup={pickable ? "dialog" : undefined}
              className="flex h-10 min-w-0 items-center gap-1 rounded-full px-3 font-display text-lg font-bold uppercase tracking-wide active:bg-muted disabled:active:bg-transparent"
            >
              <span className="truncate">{capitalize(periodLabel(period, anchor, now))}</span>
              {pickable && <ChevronDown className="h-4 w-4 shrink-0 opacity-50" aria-hidden />}
            </button>
            {!isCurrent && (
              <button
                type="button"
                onClick={() => setAnchor(now)}
                className="h-7 shrink-0 rounded-full bg-foreground px-2.5 text-[11px] font-bold uppercase tracking-wide text-background active:scale-95"
              >
                Oggi
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={() => setAnchor(shiftPeriod(period as Exclude<Period, "all">, anchor, 1))}
            disabled={!forward}
            aria-label="Periodo successivo"
            className={cn(arrow, period === "all" && "invisible")}
          >
            <ChevronRight className="h-5 w-5" />
          </button>
        </div>
      )}

      {pickers}
    </div>
  );
}

/** Il tipo di periodo in un menu a tendina */
function PeriodMenu({
  value,
  options,
  onChange,
}: {
  value: Period;
  options: readonly { value: Period; label: string }[];
  onChange: (p: Period) => void;
}) {
  const current = options.find((o) => o.value === value)?.label ?? "";
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger
        aria-label={`Periodo: ${current}`}
        className="flex h-9 items-center gap-1 rounded-full border border-border bg-card pl-3.5 pr-2.5 text-sm font-semibold transition active:scale-95 data-[state=open]:bg-muted"
      >
        {current}
        <ChevronDown className="h-4 w-4 opacity-50" aria-hidden />
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="end"
          sideOffset={6}
          className="z-50 min-w-[168px] rounded-2xl border border-border/60 bg-popover p-1.5 text-popover-foreground shadow-lg"
        >
          <DropdownMenu.RadioGroup value={value} onValueChange={(v) => onChange(v as Period)}>
            {options.map((o) => (
              <DropdownMenu.RadioItem
                key={o.value}
                value={o.value}
                className="flex h-11 cursor-pointer select-none items-center justify-between gap-3 rounded-xl px-3 text-sm font-medium outline-none data-[highlighted]:bg-muted data-[state=checked]:font-semibold"
              >
                {o.label}
                <DropdownMenu.ItemIndicator>
                  <Check className="h-4 w-4" aria-hidden />
                </DropdownMenu.ItemIndicator>
              </DropdownMenu.RadioItem>
            ))}
          </DropdownMenu.RadioGroup>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

/** Oltre questo spostamento orizzontale (px) lo scorrimento cambia periodo */
const SWIPE_PX = 60;

/**
 * Il contenuto che cambia col periodo: entra con una breve animazione e si
 * scorre a destra/sinistra per passare al periodo prima o dopo.
 */
export function PeriodSwipe({
  selection,
  now,
  first,
  children,
}: {
  selection: PeriodSelection;
  now: Date;
  first: Date | null;
  children: React.ReactNode;
}) {
  const { period, anchor, setAnchor } = selection;
  const reduce = useReducedMotion();
  const { back, forward } = limits(period, anchor, now, first);
  const span = periodWindow(period, anchor, now);

  const step = (direction: number) => {
    if (period === "all" || (direction < 0 && !back) || (direction > 0 && !forward)) return;
    setAnchor(shiftPeriod(period, anchor, direction));
  };

  return (
    <AnimatePresence mode="wait" initial={false}>
      <motion.div
        key={`${period}-${span.from?.toISOString() ?? "all"}`}
        initial={reduce ? false : { opacity: 0, x: 12 }}
        animate={{ opacity: 1, x: 0 }}
        exit={reduce ? undefined : { opacity: 0, x: -12 }}
        transition={{ duration: 0.18 }}
        drag={period === "all" ? false : "x"}
        dragConstraints={{ left: 0, right: 0 }}
        dragElastic={0.25}
        dragDirectionLock
        onDragEnd={(_, info) => {
          if (info.offset.x < -SWIPE_PX) step(1);
          else if (info.offset.x > SWIPE_PX) step(-1);
        }}
        className="touch-pan-y"
      >
        {children}
      </motion.div>
    </AnimatePresence>
  );
}
