"use client";

import { useState } from "react";
import { Search } from "lucide-react";
import { cn } from "@/lib/utils";
import { answerError } from "@/lib/plan-import/review";
import type { ImportQuestion as Question } from "@/lib/plan-import/types";
import { ExerciseSelector } from "@/components/session/exercise-selector";

function Choice({ selected, onClick, children, wide }: { selected: boolean; onClick: () => void; children: React.ReactNode; wide?: boolean }) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      onClick={onClick}
      className={cn(
        "min-h-11 rounded-2xl border px-4 text-sm font-semibold transition-colors active:scale-[0.98]",
        wide ? "w-full py-2.5 text-left" : "min-w-11 tabular-nums",
        selected ? "border-foreground bg-foreground text-background" : "border-border bg-background"
      )}
    >
      {children}
    </button>
  );
}

/** Una domanda dell'importazione: risposte rapide, un campo numerico o la ricerca di un esercizio */
export function ImportQuestion({
  question,
  value,
  onChange,
}: {
  question: Question;
  value: string | undefined;
  onChange: (value: string) => void;
}) {
  const [picking, setPicking] = useState(false);
  const [picked, setPicked] = useState<{ value: string; label: string } | null>(null);
  const options = [...(question.options ?? [])];
  if (picked && !options.some((o) => o.value === picked.value)) options.splice(options.length - 1, 0, picked);
  const isOption = options.some((o) => o.value === value);
  const typed = value != null && !isOption ? value : "";
  const error = value ? answerError(question, value) : null;
  const wide = question.kind === "match";

  return (
    <fieldset className="rounded-3xl bg-card p-5 ring-1 ring-border/60">
      <legend className="sr-only">{question.title}</legend>
      <p className="font-semibold leading-snug">{question.title}</p>
      {question.detail && <p className="mt-1 text-sm text-muted-foreground">{question.detail}</p>}

      <div role="radiogroup" aria-label={question.title} className={cn("mt-4 gap-2", wide ? "flex flex-col" : "flex flex-wrap")}>
        {options.map((o) => (
          <Choice key={o.value} selected={value === o.value} onClick={() => onChange(o.value)} wide={wide}>
            {o.label}
          </Choice>
        ))}
      </div>

      {question.allowSearch && (
        <button
          type="button"
          onClick={() => setPicking(true)}
          className="mt-2 flex min-h-11 w-full items-center gap-2 rounded-2xl px-4 text-sm font-medium text-muted-foreground active:bg-muted"
        >
          <Search className="h-4 w-4" aria-hidden /> Cerca un altro esercizio
        </button>
      )}

      {question.input && (
        <label className="mt-3 flex items-center gap-3 text-sm text-muted-foreground">
          {question.input === "reps" ? "Oppure scrivi" : question.kind === "rest" ? "Secondi" : "Altro valore"}
          <input
            inputMode={question.input === "reps" ? "text" : "numeric"}
            value={typed}
            onChange={(e) => onChange(e.target.value)}
            placeholder={question.input === "reps" ? "8-12" : ""}
            className="h-11 w-28 rounded-xl border border-border bg-background px-3 text-base text-foreground tabular-nums"
          />
        </label>
      )}
      {error && <p className="mt-2 text-sm text-destructive-strong">{error}</p>}

      {picking && (
        <ExerciseSelector
          onClose={() => setPicking(false)}
          onSelect={(ex) => {
            const option = { value: ex.id, label: ex.nameIt ?? ex.name };
            setPicked(option);
            onChange(option.value);
            setPicking(false);
          }}
        />
      )}
    </fieldset>
  );
}
