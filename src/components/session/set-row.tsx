"use client";

import { memo, useEffect, useRef, useState } from "react";
import { useSessionStore } from "@/store/session-store";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { ArrowDown, ArrowUp, Check, Minus, Plus, Trash2 } from "lucide-react";
import { cn } from "@/lib/utils";
import type { LoggedSet } from "@/lib/progression";
import { setDelta, type SetDelta, type SetDeltaKind } from "@/lib/set-delta";
import {
  FIELD_LABEL,
  FIELD_NAME,
  TRACKING,
  formatDistance,
  formatDuration,
  formatPace,
  formatSeconds,
  formatSet,
  missingRequired,
  pace,
  parseDuration,
  type MetricKey,
  type TrackingType,
} from "@/lib/tracking";
import type { ActiveSet } from "@/types";

interface Props {
  exerciseId: string;
  set: ActiveSet;
  index: number;
  /** Stessa serie l'ultima volta (stesso giorno del piano, se c'è) */
  previous?: LoggedSet;
  onRemove?: (index: number) => void;
  /** Etichetta al posto del numero (superset: "A1", "B1") */
  label?: string;
  /** Cosa si misura: decide i campi della riga */
  trackingType?: TrackingType;
  /** Metri del passo: 500 per vogatore e SkiErg, 1000 per il resto */
  paceBase?: number;
}

/**
 * Colonne della riga: numero (apre il menu con "Elimina serie"), uno o due campi, spunta.
 * L'eliminazione non sta accanto alla spunta: un tocco sbagliato non cancella la serie.
 * Peso × ripetizioni ha le ripetizioni strette; gli altri due campi sono larghi uguali.
 */
export const setGrid = (wide = false, type: TrackingType = "WEIGHT_REPS") => {
  const first = wide ? "1.75rem" : "1.25rem";
  const fields = type === "WEIGHT_REPS" ? "minmax(0,1fr)_3.5rem" : "minmax(0,1fr)_minmax(0,1fr)";
  return `grid grid-cols-[${first}_${fields}_3rem] gap-1.5`;
};

/* Tailwind genera solo classi scritte per intero: le combinazioni usate */
// grid-cols-[1.25rem_minmax(0,1fr)_3.5rem_3rem] grid-cols-[1.75rem_minmax(0,1fr)_3.5rem_3rem]
// grid-cols-[1.25rem_minmax(0,1fr)_minmax(0,1fr)_3rem] grid-cols-[1.75rem_minmax(0,1fr)_minmax(0,1fr)_3rem]

/** Intestazione delle colonne, uguale alla riga */
export function SetHeader({ trackingType = "WEIGHT_REPS", wide = false }: { trackingType?: TrackingType; wide?: boolean }) {
  const fields = TRACKING[trackingType].fields;
  return (
    <div className={cn(setGrid(wide, trackingType), "px-1 pt-1 text-[11px] font-medium text-muted-foreground")}>
      <span className="text-center">#</span>
      {fields.map((key) => (
        <span key={key} className={cn("text-center", fields.length === 1 && "col-span-2")}>
          {FIELD_LABEL[key]}
        </span>
      ))}
      <span className="text-center">Fatta</span>
    </div>
  );
}

const WEIGHT_STEP = 2.5;

const toNumber = (value: string, parse: (v: string) => number) => {
  const n = parse(value.replace(",", "."));
  return Number.isNaN(n) ? undefined : n;
};

/** Virgola decimale, come nel resto dell'app (82,5) */
const formatWeight = (n: number) => (n % 1 === 0 ? n.toString() : n.toFixed(2).replace(/0$/, "").replace(".", ","));
const formatPlain = (n: number) => n.toString();

/** Come si legge e si scrive ogni campo */
const FIELD: Record<MetricKey, { parse: (v: string) => number | undefined; format: (n: number) => string; inputMode: "decimal" | "numeric"; placeholder: string; aria: string }> = {
  weight: { parse: (v) => toNumber(v, parseFloat), format: formatWeight, inputMode: "decimal", placeholder: "kg", aria: "Peso in kg" },
  reps: { parse: (v) => toNumber(v, (x) => parseInt(x, 10)), format: formatPlain, inputMode: "numeric", placeholder: "reps", aria: "Ripetizioni" },
  distance: { parse: (v) => toNumber(v, parseFloat), format: formatWeight, inputMode: "decimal", placeholder: "metri", aria: "Distanza in metri" },
  // "145" diventa 1:45: niente due punti da cercare sulla tastiera
  duration: { parse: (v) => parseDuration(v) ?? undefined, format: formatDuration, inputMode: "numeric", placeholder: "m:ss", aria: "Tempo (minuti e secondi)" },
  calories: { parse: (v) => toNumber(v, (x) => parseInt(x, 10)), format: formatPlain, inputMode: "numeric", placeholder: "kcal", aria: "Calorie" },
};

const stepButton =
  "h-9 w-8 shrink-0 flex items-center justify-center rounded-lg text-muted-foreground active:bg-muted touch-manipulation disabled:opacity-30";

const numberInput =
  "w-full min-w-0 text-center text-base font-semibold bg-muted/40 rounded-lg h-9 tabular-nums border-0 outline-none focus:ring-1 focus:ring-primary disabled:bg-transparent [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none";

/** Unità e lettura per screen reader di ogni differenza */
const DELTA_TEXT: Record<SetDeltaKind, (d: SetDelta, base: number) => string> = {
  volume: (d) => `${formatWeight(Math.abs(d.diff))} kg vol.`,
  reps: (d) => `${Math.abs(d.diff)} rip.`,
  weight: (d) => `${formatWeight(Math.abs(d.diff))} kg`,
  time: (d) => formatSeconds(d.diff),
  distance: (d) => formatDistance(Math.abs(d.diff)),
  pace: (d, base) => `${formatSeconds(d.diff)}/${base === 1000 ? "km" : `${base} m`}`,
  calories: (d) => `${Math.abs(d.diff)} kcal`,
  calorieRate: (d) => `${formatWeight(Math.round(Math.abs(d.diff) * 10) / 10)} kcal/min`,
};

/**
 * Sotto la serie: il passo (esercizi a metri + tempo) e "Scorsa …" con la
 * differenza. Verde se va meglio, ambra se va peggio: per il tempo sui
 * metri fissi meno è meglio, per il plank più è meglio.
 */
function SetHint({
  previous,
  set,
  type,
  paceBase,
}: {
  previous?: LoggedSet;
  set: ActiveSet;
  type: TrackingType;
  paceBase: number;
}) {
  const label = previous ? formatSet(type, previous) : "";
  const delta = previous && label ? setDelta(previous, set, type, paceBase) : null;
  const currentPace = type === "DISTANCE_TIME" ? pace(set.distance, set.duration, paceBase) : null;
  if (!label && currentPace == null) return null;
  const Arrow = delta && delta.diff < 0 ? ArrowDown : ArrowUp;

  return (
    <p className="col-start-2 col-span-2 -mt-0.5 flex flex-wrap items-center justify-center gap-x-1.5 text-[11px] leading-tight text-muted-foreground tabular-nums">
      {currentPace != null && <span className="font-semibold text-foreground/80">{formatPace(currentPace, paceBase)}</span>}
      {label && (
        <span>
          Scorsa <span className="font-semibold text-foreground/80">{label}</span>
        </span>
      )}
      {delta && delta.better != null && (
        <span
          className={cn(
            "inline-flex items-center whitespace-nowrap font-semibold",
            delta.better ? "text-success" : "text-amber-600 dark:text-amber-400"
          )}
        >
          <Arrow className="h-3 w-3" aria-hidden />
          {DELTA_TEXT[delta.kind](delta, paceBase)}
          <span className="sr-only">{delta.better ? ", meglio dell'ultima volta" : ", peggio dell'ultima volta"}</span>
        </span>
      )}
    </p>
  );
}

/** Campo numerico locale, riallineato quando il valore cambia dallo store */
function useSyncedField(value: number | undefined, key: MetricKey) {
  const { parse, format } = FIELD[key];
  const [text, setText] = useState(value == null ? "" : format(value));
  useEffect(() => {
    if ((parse(text) ?? null) !== (value ?? null)) setText(value == null ? "" : format(value));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);
  return [text, setText] as const;
}

/** Un campo della riga; il peso ha i pulsanti −/+ */
function MetricInput({
  field,
  value,
  locked,
  suggested,
  invalid,
  onChange,
  className,
}: {
  field: MetricKey;
  value: number | undefined;
  locked: boolean;
  suggested: boolean;
  /** Campo obbligatorio rimasto vuoto al tentativo di spuntare la serie */
  invalid?: boolean;
  onChange: (value: number | undefined) => void;
  className?: string;
}) {
  const [text, setText] = useSyncedField(value, field);
  const spec = FIELD[field];

  const input = (
    <input
      type="text"
      inputMode={spec.inputMode}
      aria-label={spec.aria}
      aria-invalid={invalid || undefined}
      data-field={field}
      value={text}
      onFocus={(e) => e.target.select()}
      onChange={(e) => {
        setText(e.target.value);
        onChange(spec.parse(e.target.value));
      }}
      // Il tempo scritto "145" diventa "1:45" uscendo dal campo
      onBlur={() => value != null && setText(spec.format(value))}
      className={cn(numberInput, suggested && "text-muted-foreground/60", invalid && "ring-2 ring-destructive-strong focus:ring-2 focus:ring-destructive-strong")}
      placeholder={spec.placeholder}
      disabled={locked}
    />
  );

  if (field !== "weight") return <div className={cn("min-w-0", className)}>{input}</div>;

  const adjust = (delta: number) => {
    const next = Math.max(0, (spec.parse(text) ?? 0) + delta);
    setText(spec.format(next));
    onChange(next);
  };
  return (
    <div className={cn("flex min-w-0 items-center gap-0.5", className)}>
      <button type="button" aria-label="Diminuisci peso" className={stepButton} onClick={() => adjust(-WEIGHT_STEP)} disabled={locked}>
        <Minus className="h-4 w-4" />
      </button>
      {input}
      <button type="button" aria-label="Aumenta peso" className={stepButton} onClick={() => adjust(WEIGHT_STEP)} disabled={locked}>
        <Plus className="h-4 w-4" />
      </button>
    </div>
  );
}

/** Numero della serie: toccandolo si apre il menu con "Elimina serie" */
function SetNumber({ text, warmup, onRemove }: { text: string; warmup: boolean; onRemove?: () => void }) {
  const tone = warmup ? "text-yellow-700 dark:text-yellow-400" : "text-muted-foreground";
  if (!onRemove) return <span className={cn("text-center text-sm font-semibold tabular-nums", tone)}>{text}</span>;
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger
        aria-label={`Serie ${text}: opzioni`}
        className={cn(
          // Area di tocco di 44 px che sborda nel margine della riga
          "-mx-2 flex h-11 items-center justify-center rounded-lg text-sm font-semibold tabular-nums underline decoration-dotted underline-offset-4 touch-manipulation active:bg-muted",
          tone
        )}
      >
        {text}
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="start"
          sideOffset={4}
          className="z-50 min-w-40 rounded-xl border border-border bg-card p-1 shadow-lg"
        >
          <DropdownMenu.Item
            onSelect={onRemove}
            className="flex min-h-11 cursor-pointer items-center gap-2 rounded-lg px-3 text-sm font-medium text-destructive-strong outline-none data-[highlighted]:bg-muted"
          >
            <Trash2 className="h-4 w-4" aria-hidden /> Elimina serie
          </DropdownMenu.Item>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

function SetRowComponent({ exerciseId, set, index, previous, onRemove, label, trackingType = "WEIGHT_REPS", paceBase = 500 }: Props) {
  const updateSet = useSessionStore((s) => s.updateSet);
  const completeSet = useSessionStore((s) => s.completeSet);
  const uncompleteSet = useSessionStore((s) => s.uncompleteSet);
  const fields = TRACKING[trackingType].fields;

  const locked = set.completed;
  const suggested = !!set.prefilled && !set.completed;
  const rowRef = useRef<HTMLDivElement>(null);
  // Campo che manca per poter segnare la serie: una serie vuota non è una serie
  const [missing, setMissing] = useState<MetricKey | null>(null);

  const toggle = () => {
    if (set.completed) {
      uncompleteSet(exerciseId, index);
      return;
    }
    const needed = missingRequired(trackingType, set);
    if (needed) {
      setMissing(needed);
      rowRef.current?.querySelector<HTMLInputElement>(`input[data-field="${needed}"]`)?.focus();
      return;
    }
    setMissing(null);
    completeSet(exerciseId, index);
    if ("vibrate" in navigator) navigator.vibrate(30);
  };

  return (
    <div ref={rowRef} className={cn(setGrid(!!label, trackingType), "items-center rounded-lg px-1 py-1", set.completed && "bg-success/10")}>
      <SetNumber
        text={set.type === "WARMUP" ? "W" : label ?? String(set.setNumber)}
        warmup={set.type === "WARMUP"}
        onRemove={!set.completed && onRemove ? () => onRemove(index) : undefined}
      />

      {fields.map((field) => (
        <MetricInput
          key={field}
          field={field}
          value={set[field]}
          locked={locked}
          suggested={suggested}
          invalid={missing === field}
          onChange={(value) => {
            if (missing === field) setMissing(null);
            updateSet(exerciseId, index, { [field]: value });
          }}
          className={fields.length === 1 ? "col-span-2" : undefined}
        />
      ))}

      <button
        type="button"
        onClick={toggle}
        aria-pressed={set.completed}
        aria-label={set.completed ? "Segna la serie come non fatta" : "Segna la serie come fatta"}
        className={cn(
          "h-12 w-12 justify-self-center rounded-full flex items-center justify-center touch-manipulation transition-colors",
          set.completed ? "bg-success text-success-foreground" : "border-2 border-border text-muted-foreground active:border-success"
        )}
      >
        <Check className="h-5 w-5" />
      </button>


      <SetHint previous={previous} set={set} type={trackingType} paceBase={paceBase} />

      <p role="status" className={cn("col-span-full px-1 text-xs font-medium text-destructive-strong", !missing && "sr-only")}>
        {missing ? `Inserisci ${FIELD_NAME[missing]} per segnare la serie` : ""}
      </p>
    </div>
  );
}

/** Si ridisegna solo quando cambia la sua serie: le liste lunghe restano fluide */
export const SetRow = memo(SetRowComponent);
