"use client";

import { Check } from "lucide-react";
import { PICKABLE_SPORTS, SPORT_INFO, type Sport } from "@/lib/sports";
import { cn } from "@/lib/utils";
import { SPORT_STYLE } from "./sport-style";

/** Scelta multipla degli sport praticati: una riga per sport, tocca per aggiungere o togliere */
export function SportPicker({ value, onChange }: { value: Sport[]; onChange: (sports: Sport[]) => void }) {
  const toggle = (sport: Sport) =>
    onChange(value.includes(sport) ? value.filter((s) => s !== sport) : [...value, sport]);

  return (
    <div role="group" aria-label="Sport praticati" className="grid grid-cols-1 gap-2 sm:grid-cols-2">
      {PICKABLE_SPORTS.map((sport) => {
        const { label, hint } = SPORT_INFO[sport];
        const { icon: Icon, tile } = SPORT_STYLE[sport];
        const selected = value.includes(sport);
        return (
          <button
            key={sport}
            type="button"
            role="checkbox"
            aria-checked={selected}
            onClick={() => toggle(sport)}
            className={cn(
              "flex min-h-14 items-center gap-3 rounded-2xl border p-3 text-left transition-colors active:bg-muted/60",
              selected ? "border-foreground bg-card" : "border-border/60 bg-muted/40"
            )}
          >
            <span className={cn("flex h-10 w-10 shrink-0 items-center justify-center rounded-xl", tile)}>
              <Icon className="h-5 w-5" aria-hidden />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block font-semibold leading-tight">{label}</span>
              <span className="block truncate text-xs text-muted-foreground">{hint}</span>
            </span>
            <span
              className={cn(
                "flex h-6 w-6 shrink-0 items-center justify-center rounded-md border-2",
                selected ? "border-foreground bg-foreground text-background" : "border-border"
              )}
              aria-hidden
            >
              {selected && <Check className="h-3.5 w-3.5" />}
            </span>
          </button>
        );
      })}
    </div>
  );
}
