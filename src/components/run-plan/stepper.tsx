"use client";

import { Minus, Plus } from "lucide-react";

/** Valore con − e +, grande e facile da toccare anche correndo verso la porta */
export function Stepper({
  label,
  value,
  display,
  step,
  min,
  max,
  onChange,
}: {
  label: string;
  value: number;
  display: string;
  step: number;
  min: number;
  max: number;
  onChange: (value: number) => void;
}) {
  const set = (v: number) => onChange(Math.min(max, Math.max(min, Math.round(v * 100) / 100)));
  return (
    <div className="flex items-center justify-between gap-3 rounded-2xl bg-muted/60 p-1.5 pl-4">
      <span className="text-sm text-muted-foreground">{label}</span>
      <div className="flex items-center gap-1">
        <button
          type="button"
          onClick={() => set(value - step)}
          disabled={value <= min}
          aria-label={`${label}: meno`}
          className="flex h-11 w-11 items-center justify-center rounded-xl bg-background active:scale-95 disabled:opacity-40"
        >
          <Minus className="h-4 w-4" aria-hidden />
        </button>
        <span className="min-w-[5.5rem] text-center font-display text-xl font-bold tabular-nums" aria-live="polite">
          {display}
        </span>
        <button
          type="button"
          onClick={() => set(value + step)}
          disabled={value >= max}
          aria-label={`${label}: più`}
          className="flex h-11 w-11 items-center justify-center rounded-xl bg-background active:scale-95 disabled:opacity-40"
        >
          <Plus className="h-4 w-4" aria-hidden />
        </button>
      </div>
    </div>
  );
}
