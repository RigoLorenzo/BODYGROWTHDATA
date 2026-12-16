import Link from "next/link";
import { Brain, Droplet, Footprints, Gauge, HeartPulse, Moon, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import type { Tone } from "@/lib/wellness/insights";

/**
 * Linguaggio visivo del Benessere: ogni area ha un colore (come le
 * categorie muscolari: sono dati, non significati), un anello per i
 * punteggi e una piccola linea dell'andamento recente.
 */

export type Domain = "ready" | "sleep" | "heart" | "steps" | "stress" | "spo2";

interface DomainStyle {
  icon: LucideIcon;
  /** riquadro dell'icona */
  tile: string;
  /** linea e punti dei grafici piccoli */
  stroke: string;
  /** punto finale della linea */
  bg: string;
}

// Classi complete: Tailwind le genera solo se le trova scritte per intero
export const DOMAIN: Record<Domain, DomainStyle> = {
  ready: { icon: Gauge, tile: "bg-foreground/10 text-foreground", stroke: "stroke-foreground", bg: "bg-foreground" },
  sleep: {
    icon: Moon,
    tile: "bg-indigo-500/15 text-indigo-700 dark:text-indigo-300",
    stroke: "stroke-indigo-500",
    bg: "bg-indigo-500",
  },
  heart: {
    icon: HeartPulse,
    tile: "bg-rose-500/15 text-rose-700 dark:text-rose-300",
    stroke: "stroke-rose-500",
    bg: "bg-rose-500",
  },
  // I passi sono progresso verso un obiettivo: il colore del brand
  steps: { icon: Footprints, tile: "bg-brand/20 text-brand-strong", stroke: "stroke-brand", bg: "bg-brand" },
  stress: {
    icon: Brain,
    tile: "bg-amber-500/15 text-amber-700 dark:text-amber-300",
    stroke: "stroke-amber-500",
    bg: "bg-amber-500",
  },
  spo2: { icon: Droplet, tile: "bg-sky-500/15 text-sky-700 dark:text-sky-300", stroke: "stroke-sky-500", bg: "bg-sky-500" },
};

/** Colore di un giudizio sulle superfici invertite (bg-foreground) */
export const INVERSE_TONE: Record<Tone, { text: string; stroke: string; bar: string }> = {
  good: { text: "text-success-inverse", stroke: "stroke-success-inverse", bar: "bg-success-inverse" },
  neutral: { text: "text-background", stroke: "stroke-background", bar: "bg-background" },
  warn: { text: "text-amber-300 dark:text-amber-600", stroke: "stroke-amber-300 dark:stroke-amber-600", bar: "bg-amber-300 dark:bg-amber-600" },
  bad: { text: "text-red-300 dark:text-red-600", stroke: "stroke-red-300 dark:stroke-red-600", bar: "bg-red-300 dark:bg-red-600" },
};

/** Giudizio di un fattore 0-100, per colorarne la barra */
export const factorTone = (score: number): Tone => (score >= 75 ? "good" : score >= 55 ? "neutral" : score >= 40 ? "warn" : "bad");

export function DomainIcon({ domain, className }: { domain: Domain; className?: string }) {
  const { icon: Icon, tile } = DOMAIN[domain];
  return (
    <span className={cn("flex h-8 w-8 shrink-0 items-center justify-center rounded-xl", tile, className)}>
      <Icon className="h-4 w-4" aria-hidden />
    </span>
  );
}

/** Anello di un punteggio 0-100 con il numero al centro */
export function ScoreRing({
  value,
  size = 112,
  stroke = 10,
  strokeClass,
  trackClass = "stroke-current opacity-15",
  label,
  children,
}: {
  value: number;
  size?: number;
  stroke?: number;
  strokeClass: string;
  trackClass?: string;
  /** testo per gli screen reader */
  label: string;
  children?: React.ReactNode;
}) {
  const r = (size - stroke) / 2;
  const circumference = 2 * Math.PI * r;
  const ratio = Math.min(1, Math.max(0, value / 100));
  return (
    <span className="relative inline-flex shrink-0 items-center justify-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90" role="img" aria-label={label}>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={stroke} className={trackClass} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - ratio)}
          className={cn("transition-[stroke-dashoffset] duration-700 ease-out", strokeClass)}
        />
      </svg>
      <span className="absolute inset-0 flex flex-col items-center justify-center">{children}</span>
    </span>
  );
}

const SPARK_W = 100;

/**
 * Andamento in piccolo (ultimi giorni): niente assi, solo la forma e
 * l'ultimo punto evidenziato. I giorni senza dato interrompono la linea.
 */
export function Sparkline({
  values,
  domain,
  height = 32,
  className,
}: {
  values: (number | null)[];
  domain: Domain;
  height?: number;
  className?: string;
}) {
  const known = values.filter((v): v is number => v != null);
  if (known.length < 2) return <div style={{ height }} className={className} aria-hidden />;
  const min = Math.min(...known);
  const max = Math.max(...known);
  const span = max - min || 1;
  const pad = 4;
  const x = (i: number) => (values.length === 1 ? SPARK_W / 2 : (i / (values.length - 1)) * SPARK_W);
  const y = (v: number) => pad + (1 - (v - min) / span) * (height - pad * 2);
  // Tratti continui tra giorni con dato
  const segments: string[] = [];
  let current = "";
  values.forEach((v, i) => {
    if (v == null) {
      if (current) segments.push(current);
      current = "";
      return;
    }
    current += `${current ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`;
  });
  if (current) segments.push(current);
  const lastIndex = values.map((v, i) => (v != null ? i : -1)).filter((i) => i >= 0).at(-1)!;
  const style = DOMAIN[domain];
  return (
    <div className={cn("relative w-full", className)} style={{ height }} aria-hidden>
      <svg viewBox={`0 0 ${SPARK_W} ${height}`} preserveAspectRatio="none" className="absolute inset-0 h-full w-full overflow-visible">
        {segments.map((d, i) => (
          <path
            key={i}
            d={d}
            fill="none"
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
            vectorEffect="non-scaling-stroke"
            className={cn(style.stroke, "opacity-70")}
          />
        ))}
      </svg>
      {/* Il punto fuori dall'SVG: con la scala libera un cerchio diventerebbe un ovale */}
      <span
        className={cn("absolute h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full", style.bg)}
        style={{ left: `${(x(lastIndex) / SPARK_W) * 100}%`, top: y(values[lastIndex]!) }}
      />
    </div>
  );
}

/** Confronto con il proprio solito, colorato solo quando c'è un giudizio */
export interface MetricNote {
  text: string;
  tone?: "good" | "bad" | "neutral";
}

const NOTE_TONE = {
  good: "text-success",
  bad: "text-destructive-strong",
  neutral: "text-muted-foreground",
} as const;

/**
 * Riquadro di una misura del giorno: icona dell'area, valore, confronto con
 * il solito e l'andamento degli ultimi giorni. Tutto il riquadro porta
 * alla scheda dell'area.
 */
export function MetricCard({
  domain,
  label,
  value,
  unit,
  note,
  spark,
  href,
}: {
  domain: Domain;
  label: string;
  value: React.ReactNode;
  unit?: string;
  note?: MetricNote | null;
  spark?: (number | null)[];
  href: string;
}) {
  return (
    <Link
      href={href}
      scroll={false}
      className="flex min-h-[148px] flex-col rounded-3xl border border-border/60 bg-card p-4 transition active:scale-[0.98] active:bg-muted/40"
    >
      <div className="flex items-center gap-2">
        <DomainIcon domain={domain} />
        <span className="min-w-0 truncate text-[11px] font-medium uppercase tracking-wider text-muted-foreground">{label}</span>
      </div>
      <p className="mt-3 flex items-baseline gap-1 font-display text-[32px] font-bold leading-none tabular-nums">
        {value}
        {unit && <span className="font-sans text-xs font-medium text-muted-foreground">{unit}</span>}
      </p>
      <p className={cn("mt-1 min-h-4 text-xs", NOTE_TONE[note?.tone ?? "neutral"])}>{note?.text ?? ""}</p>
      {spark && (
        <div className="mt-auto pt-2">
          <Sparkline values={spark} domain={domain} height={30} />
        </div>
      )}
    </Link>
  );
}

export interface FocusStat {
  label: string;
  value: React.ReactNode;
  unit?: string;
  detail?: string;
}

/**
 * La misura principale di una scheda in un giorno: valore grande, confronto
 * con il solito, andamento delle ultime due settimane e i dettagli sotto.
 */
export function DayFocus({
  domain,
  title,
  value,
  unit,
  note,
  spark,
  sparkLabel = "Ultimi 14 giorni",
  stats = [],
  children,
}: {
  domain: Domain;
  title: string;
  value: React.ReactNode;
  unit?: string;
  note?: MetricNote | null;
  spark?: (number | null)[];
  sparkLabel?: string;
  stats?: FocusStat[];
  children?: React.ReactNode;
}) {
  return (
    <section className="rounded-3xl border border-border/60 bg-card p-5">
      <div className="flex items-center gap-2">
        <DomainIcon domain={domain} />
        <h2 className="font-display text-xl font-bold uppercase tracking-wide">{title}</h2>
      </div>
      <div className="mt-4 flex items-end justify-between gap-4">
        <div className="min-w-0">
          <p className="flex items-baseline gap-1 font-display text-[52px] font-bold leading-none tabular-nums">
            {value}
            {unit && <span className="font-sans text-sm font-medium text-muted-foreground">{unit}</span>}
          </p>
          {note && <p className={cn("mt-1.5 text-sm font-medium", NOTE_TONE[note.tone ?? "neutral"])}>{note.text}</p>}
        </div>
        {spark && spark.some((v) => v != null) && (
          <div className="w-[42%] shrink-0">
            <Sparkline values={spark} domain={domain} height={44} />
            <p className="mt-1 text-right text-[11px] text-muted-foreground">{sparkLabel}</p>
          </div>
        )}
      </div>
      {stats.length > 0 && (
        <dl className={cn("mt-5 grid gap-2", stats.length >= 3 ? "grid-cols-3" : "grid-cols-2")}>
          {stats.map((s) => (
            <div key={s.label} className="min-w-0 rounded-2xl bg-muted/60 px-3 py-2.5">
              <dt className="truncate text-[11px] font-medium uppercase tracking-wider text-muted-foreground">{s.label}</dt>
              <dd className="mt-0.5 flex items-baseline gap-0.5 font-display text-xl font-bold tabular-nums">
                {s.value}
                {s.unit && <span className="font-sans text-[11px] font-medium text-muted-foreground">{s.unit}</span>}
              </dd>
              {s.detail && <dd className="text-[11px] leading-snug text-muted-foreground">{s.detail}</dd>}
            </div>
          ))}
        </dl>
      )}
      {children}
    </section>
  );
}
