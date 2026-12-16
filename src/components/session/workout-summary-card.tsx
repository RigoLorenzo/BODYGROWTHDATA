"use client";

import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ProgressRing } from "@/components/ui/progress-ring";
import { goalText } from "@/lib/weekly-goal";
import type { AnalyticsOverview } from "@/types";
import { motion, useReducedMotion, type Variants } from "framer-motion";
import { AlertTriangle, CalendarDays, ChevronDown, Share2, TrendingUp, Trophy, Watch, X } from "lucide-react";
import type { Prisma } from "@prisma/client";
import { cn, formatDuration } from "@/lib/utils";
import { toast } from "@/hooks/use-toast";
import { isAbnormalDuration } from "@/lib/session-duration";
import { splitDayName } from "@/lib/plan-format";
import {
  buildWorkoutShareStats,
  formatKg,
  timeOfDayTitle,
  withRunParts,
  workoutDurationSeconds,
  type ShareExercise,
  type ShareRunPart,
  type ShareMuscle,
  type WorkoutShareStats,
} from "@/lib/workout-share";
import { hiddenExercisesText, recordCountText, shareMetrics } from "./share/share-image-kit";
import { ShareWorkoutDialog } from "./share/share-workout-dialog";
import { SOURCE_NAME } from "./imported-activity-card";
import { primaryActionClass } from "@/components/ui/primary-action";
import { compareSessions, sessionTotals, type SessionTotals } from "@/lib/session-compare";
import type { NextTimeItem } from "@/lib/progression";

type WorkoutDetail = Prisma.WorkoutSessionGetPayload<{
  include: {
    personalRecords: { include: { exercise: true } };
    exercises: { include: { exercise: true; sets: true } };
  };
}>;

interface Props {
  workout: WorkoutDetail;
  /** Nome del giorno del piano ("A — Push"): titolo come nella scheda condivisa */
  dayName?: string | null;
  /** Fine allenamento: conteggio del tonnellaggio e ingresso animato */
  celebrate?: boolean;
  onClose?: () => void;
  /** Corse dell'orologio che fanno parte della seduta (es. Hyrox) */
  parts?: ShareRunPart[];
  /** Allenamenti completati quel giorno, per "Tutta la giornata" nella condivisione */
  daySessions?: number;
}

/** Esercizi visibili prima di "Mostra tutti" */
const VISIBLE_EXERCISES = 6;

/* Stessa lastra della scheda condivisa: scura in entrambi i temi, alone lime e blu */
const slabStyle: React.CSSProperties = {
  backgroundImage: [
    "radial-gradient(circle at 100% 0%, rgba(163,230,53,0.20) 0%, transparent 45%)",
    "radial-gradient(circle at 0% 100%, rgba(59,130,246,0.16) 0%, transparent 50%)",
  ].join(","),
};

const Label = ({ children, className, as: Tag = "p" }: { children: React.ReactNode; className?: string; as?: "p" | "span" }) => (
  <Tag className={cn("text-[11px] font-semibold uppercase tracking-[0.18em] text-zinc-500", className)}>{children}</Tag>
);

/** I quattro numeri della seduta, tutti allo stesso livello (come nell'immagine condivisa) */
function Metrics({ stats }: { stats: WorkoutShareStats }) {
  return (
    <dl className="grid grid-cols-2 border-t border-white/10">
      {shareMetrics(stats).map((item, i) => (
        <div key={item.label} className={cn("min-w-0 border-b border-white/10 py-3", i % 2 === 1 ? "border-l pl-4" : "pr-4")}>
          <dd className="flex items-baseline gap-1 font-display font-bold leading-none tabular-nums text-zinc-50">
            <span className="truncate text-[2.5rem]">{item.value}</span>
            {item.unit && <span className="text-lg text-zinc-400">{item.unit}</span>}
          </dd>
          <dt className="mt-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-zinc-500">{item.label}</dt>
        </div>
      ))}
    </dl>
  );
}

/** A fine seduta i record sono la notizia: uno per riga, in evidenza */
function NewRecords({ stats }: { stats: WorkoutShareStats }) {
  return (
    <div className="rounded-2xl bg-brand-bright/10 p-4 ring-1 ring-brand-bright/30">
      <p className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.18em] text-brand-bright">
        <Trophy className="h-4 w-4" aria-hidden /> {stats.records.length === 1 ? "Nuovo record" : `${stats.records.length} nuovi record`}
      </p>
      <ul className="mt-2 space-y-1.5">
        {stats.records.map((record) => (
          <li key={record.exerciseName} className="flex items-baseline justify-between gap-3">
            <span className="truncate text-sm font-semibold text-zinc-50">{record.exerciseName}</span>
            <span className="shrink-0 font-display text-xl font-bold tabular-nums text-brand-bright">{record.label}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Dopo la seduta: a che punto è la settimana (letto di nuovo, include la seduta appena salvata) */
function WeekGoalLine() {
  const { data } = useQuery<AnalyticsOverview>({
    queryKey: ["analytics", "overview"],
    queryFn: async () => {
      const res = await fetch("/api/analytics?type=overview");
      if (!res.ok) throw new Error("overview");
      return res.json();
    },
    staleTime: 0,
  });
  const goal = data?.goal;
  if (!goal || goal.items.length === 0) return null;
  return (
    <div className="flex items-center gap-3 rounded-2xl bg-white/5 p-3 ring-1 ring-white/10">
      <ProgressRing ratio={Math.min(...goal.items.map((i) => i.ratio))} size={40} stroke={4} label="Obiettivo della settimana" />
      <div className="min-w-0">
        <p className="text-sm font-semibold text-zinc-50">
          {goal.reached ? "Obiettivo della settimana raggiunto!" : goal.items.map(goalText).join(" · ")}
        </p>
        <p className="text-xs text-zinc-400">
          {goal.weeksInARow > 1 ? `${goal.weeksInARow} settimane di fila` : goal.reached ? "Continua così" : "Questa settimana"}
        </p>
      </div>
    </div>
  );
}

/** Frase di chiusura e pesi proposti per la prossima volta (doppia progressione sul piano) */
function NextTime({ workout }: { workout: WorkoutDetail }) {
  const { data } = useQuery<{ verdict: string; next: NextTimeItem[] }>({
    queryKey: ["session", workout.id, "next"],
    queryFn: async () => {
      const res = await fetch(`/api/sessions/${workout.id}/next`);
      if (!res.ok) throw new Error("next");
      return res.json();
    },
    staleTime: 5 * 60 * 1000,
  });
  if (!data) return null;
  const ups = data.next.filter((n) => n.kind === "up").slice(0, 4);
  return (
    <div className="rounded-2xl bg-white/5 p-3">
      <p className="text-sm font-semibold text-zinc-50">{data.verdict}</p>
      {ups.length > 0 && (
        <>
          <p className="mt-3 text-[11px] font-semibold uppercase tracking-[0.14em] text-zinc-500">Prossima volta</p>
          <ul className="mt-1.5 space-y-1">
            {ups.map((n) => (
              <li key={n.exercise} className="flex items-baseline justify-between gap-3 text-sm">
                <span className="flex min-w-0 items-center gap-1.5 truncate text-zinc-300">
                  <TrendingUp className="h-3.5 w-3.5 shrink-0 text-brand-bright" aria-hidden /> {n.exercise}
                </span>
                <span className="shrink-0 font-display text-base font-bold tabular-nums text-brand-bright">{n.target}</span>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

/** La serie più pesante, in una riga discreta */
/** Rispetto all'ultima volta dello stesso giorno del piano: in lime ciò che cresce */
function PreviousLine({ workout, stats }: { workout: WorkoutDetail; stats: WorkoutShareStats }) {
  const { data: previous } = useQuery<SessionTotals | null>({
    queryKey: ["session", workout.id, "previous"],
    queryFn: async () => {
      const res = await fetch(`/api/sessions/${workout.id}/previous`);
      if (!res.ok) return null;
      return res.json();
    },
    enabled: !!workout.programDayId,
    staleTime: 5 * 60 * 1000,
  });
  if (!previous) return null;
  const diffs = compareSessions(sessionTotals(workout.startedAt, stats), previous);
  const when = new Date(previous.startedAt).toLocaleDateString("it-IT", { day: "numeric", month: "short" });
  return (
    <div className="rounded-2xl bg-white/5 p-3">
      <p suppressHydrationWarning className="text-[11px] font-semibold uppercase tracking-[0.14em] text-zinc-500">
        Rispetto all&apos;ultima volta · {when}
      </p>
      <dl className="mt-2 grid grid-cols-3 gap-2">
        {diffs.map((d) => (
          <div key={d.key} className="min-w-0">
            <dd className={cn("truncate font-display text-lg font-bold tabular-nums leading-tight", d.diff > 0 ? "text-brand-bright" : "text-zinc-300")}>
              {d.text}
            </dd>
            <dt className="text-[11px] text-zinc-500">{d.label}</dt>
          </div>
        ))}
      </dl>
    </div>
  );
}

/**
 * Durata oltre 4 ore: quasi certamente l'allenamento è rimasto aperto.
 * Si propone la durata tipica delle tue sedute e la si applica con un tocco.
 */
function DurationFix({ workout, onFixed }: { workout: WorkoutDetail; onFixed: (seconds: number) => void }) {
  const queryClient = useQueryClient();
  const [saving, setSaving] = useState(false);
  const { data } = useQuery<{ abnormal: boolean; estimate: number | null }>({
    queryKey: ["session", workout.id, "duration"],
    queryFn: async () => {
      const res = await fetch(`/api/sessions/${workout.id}/duration`);
      if (!res.ok) throw new Error("duration");
      return res.json();
    },
    staleTime: 60 * 1000,
  });
  if (!data?.abnormal || !data.estimate) return null;
  const estimate = data.estimate;

  const apply = async () => {
    setSaving(true);
    try {
      const res = await fetch(`/api/sessions/${workout.id}/duration`, { method: "POST" });
      if (!res.ok) throw new Error();
      onFixed(estimate);
      queryClient.setQueryData(["session", workout.id, "duration"], { abnormal: false, estimate: null });
      queryClient.invalidateQueries({ queryKey: ["sessions"] });
      queryClient.invalidateQueries({ queryKey: ["analytics"] });
      toast({ title: "Durata corretta", description: `Ora risulta ${formatDuration(estimate)}.` });
    } catch {
      toast({ title: "Non corretta", description: "Controlla la connessione e riprova.", variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex items-center gap-3 rounded-2xl bg-amber-400/10 p-3 ring-1 ring-amber-400/30">
      <AlertTriangle className="h-5 w-5 shrink-0 text-amber-300" aria-hidden />
      <p className="min-w-0 flex-1 text-sm text-zinc-200">
        Sembra un allenamento rimasto aperto. Durata tipica delle tue sedute:{" "}
        <span className="font-semibold text-zinc-50">{formatDuration(estimate)}</span>.
      </p>
      <button
        type="button"
        onClick={apply}
        disabled={saving}
        className="flex min-h-11 shrink-0 items-center rounded-xl bg-zinc-50 px-3 text-sm font-semibold text-zinc-950 active:scale-[0.98] disabled:opacity-60"
      >
        {saving ? "…" : "Correggi"}
      </button>
    </div>
  );
}

function TopSetLine({ stats }: { stats: WorkoutShareStats }) {
  if (!stats.topSet) return null;
  return (
    <p className="flex items-baseline gap-2 text-sm">
      <Label as="span" className="shrink-0">Serie top</Label>
      <span className="whitespace-nowrap font-display text-xl font-bold text-zinc-50">
        {formatKg(stats.topSet.weight)} × {stats.topSet.reps}
      </span>
      <span className="truncate text-xs font-medium text-zinc-400">{stats.topSet.exerciseName}</span>
    </p>
  );
}

function MuscleBar({ muscles }: { muscles: ShareMuscle[] }) {
  return (
    <div>
      <Label>Muscoli allenati</Label>
      <div className="mt-2.5 flex h-2.5 gap-[3px] overflow-hidden rounded-full" aria-hidden>
        {muscles.map((m) => (
          <span key={m.muscle} className="h-full first:rounded-l-full last:rounded-r-full" style={{ width: `${m.share * 100}%`, background: m.color }} />
        ))}
      </div>
      <ul className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1.5">
        {muscles.map((m) => (
          <li key={m.muscle} className="flex items-center gap-1.5 text-xs font-medium text-zinc-400">
            <span className="h-2 w-2 rounded-full" style={{ background: m.color }} aria-hidden />
            {m.label} {Math.round(m.share * 100)}%
          </li>
        ))}
      </ul>
    </div>
  );
}

function ExerciseRow({ exercise }: { exercise: ShareExercise }) {
  return (
    <li className="flex items-center gap-3 py-2">
      <span className="h-8 w-1 shrink-0 rounded-full" style={{ background: exercise.color }} aria-hidden />
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold text-zinc-50">{exercise.name}</p>
        {exercise.pr && (
          <span className="mt-1 inline-flex items-center gap-1 rounded-full bg-brand-bright px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide text-zinc-950">
            <Trophy className="h-3 w-3" aria-hidden /> Record {exercise.pr}
          </span>
        )}
      </div>
      <p className="shrink-0 text-right font-display text-base font-semibold tabular-nums text-zinc-400">{exercise.summary}</p>
    </li>
  );
}

function ExerciseList({ stats }: { stats: WorkoutShareStats }) {
  const [expanded, setExpanded] = useState(false);
  const visible = expanded ? stats.exercises : stats.exercises.slice(0, VISIBLE_EXERCISES);
  const hidden = stats.exercises.length - visible.length;
  return (
    <div>
      <div className="flex items-center justify-between gap-3">
        <Label>Esercizi</Label>
        {stats.records.length > 0 && (
          <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.14em] text-brand-bright">
            <Trophy className="h-3.5 w-3.5" aria-hidden /> {recordCountText(stats.records.length)}
          </p>
        )}
      </div>
      <ul className="mt-1">
        {visible.map((exercise, i) => (
          <ExerciseRow key={`${exercise.name}-${i}`} exercise={exercise} />
        ))}
      </ul>
      {(hidden > 0 || expanded) && stats.exercises.length > VISIBLE_EXERCISES && (
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          aria-expanded={expanded}
          className="flex h-10 w-full items-center justify-center gap-1.5 rounded-xl text-xs font-semibold text-zinc-400 active:bg-white/5"
        >
          {expanded ? "Mostra meno" : hiddenExercisesText(hidden)}
          <ChevronDown className={cn("h-4 w-4 transition-transform", expanded && "rotate-180")} aria-hidden />
        </button>
      )}
    </div>
  );
}

const list: Variants = { show: { transition: { staggerChildren: 0.08, delayChildren: 0.1 } } };
const item: Variants = {
  hidden: { opacity: 0, y: 16 },
  show: { opacity: 1, y: 0, transition: { type: "spring", damping: 24, stiffness: 260 } },
};

/**
 * Resoconto dell'allenamento: a fine seduta e nel dettaglio. Stessi numeri e
 * stesso stile della scheda da condividere, così quello che vedi è quello
 * che pubblichi.
 */
export function WorkoutSummaryCard({ workout, dayName, celebrate = false, onClose, parts, daySessions }: Props) {
  const [shareOpen, setShareOpen] = useState(false);
  const reduce = useReducedMotion();
  // Durata corretta qui (allenamento rimasto aperto): si aggiorna senza ricaricare
  const [fixedDuration, setFixedDuration] = useState<number | null>(null);
  const shown = useMemo(
    () =>
      fixedDuration == null
        ? workout
        : { ...workout, duration: fixedDuration, endedAt: new Date(new Date(workout.startedAt).getTime() + fixedDuration * 1000) },
    [workout, fixedDuration]
  );
  // Con la corsa dell'orologio dentro: gli stessi numeri della scheda condivisa
  const stats = useMemo(() => buildWorkoutShareStats(withRunParts(shown, parts)), [shown, parts]);
  const durationAbnormal = !workout.source && fixedDuration == null && isAbnormalDuration(workoutDurationSeconds(shown));

  const started = new Date(workout.startedAt);
  const day = dayName ? splitDayName(dayName, 0) : null;
  const title = day?.title ?? workout.title ?? timeOfDayTitle(started.getHours());
  const dateLabel = started.toLocaleDateString("it-IT", { weekday: "long", day: "numeric", month: "long" });
  const timeLabel = started.toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit" });
  const animate = celebrate && !reduce;

  return (
    <motion.section
      aria-label="Riepilogo allenamento"
      className="relative overflow-hidden rounded-3xl bg-zinc-950 p-5 text-zinc-50 shadow-2xl ring-1 ring-white/10"
      style={slabStyle}
      variants={list}
      initial={animate ? "hidden" : false}
      animate="show"
    >
      <motion.header variants={item} className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          {celebrate && (
            <p className="mb-2 flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.18em] text-brand-bright">
              <span className="h-2 w-2 rounded-full bg-brand-bright" aria-hidden /> Allenamento completato
            </p>
          )}
          {/* Ora locale del telefono: il server può essere in un altro fuso */}
          <p suppressHydrationWarning className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.14em] text-zinc-300">
            <CalendarDays className="h-3.5 w-3.5" aria-hidden />
            <span className="truncate">{dateLabel}</span>
            <span className="text-zinc-500">· {timeLabel}</span>
          </p>
          {workout.source && (
            <p className="mt-2 inline-flex items-center gap-1 rounded-full bg-white/10 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-zinc-300">
              <Watch className="h-3.5 w-3.5" aria-hidden /> da {SOURCE_NAME[workout.source] ?? "smartwatch"}
            </p>
          )}
          <h2 className="mt-2 flex items-end gap-2.5 font-display font-extrabold uppercase leading-[0.9]">
            {day?.code && <span className="text-5xl text-brand-bright">{day.code}</span>}
            <span suppressHydrationWarning className={cn("min-w-0 break-words", title.length > 18 ? "text-3xl" : "text-4xl")}>
              {title}
            </span>
          </h2>
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Chiudi riepilogo"
            className="-mr-1 -mt-1 flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-zinc-400 active:bg-white/10"
          >
            <X className="h-5 w-5" />
          </button>
        )}
      </motion.header>

      {celebrate && stats.records.length > 0 && (
        <motion.div variants={item} className="mt-5">
          <NewRecords stats={stats} />
        </motion.div>
      )}
      {celebrate && !workout.source && (
        <motion.div variants={item} className="mt-3">
          <NextTime workout={workout} />
        </motion.div>
      )}
      {celebrate && (
        <motion.div variants={item} className="mt-3">
          <WeekGoalLine />
        </motion.div>
      )}
      <motion.div variants={item} className="mt-6">
        <Metrics stats={stats} />
      </motion.div>
      {durationAbnormal && (
        <motion.div variants={item} className="mt-3">
          <DurationFix workout={workout} onFixed={setFixedDuration} />
        </motion.div>
      )}
      {workout.programDayId && (
        <motion.div variants={item} className="mt-4">
          <PreviousLine workout={workout} stats={stats} />
        </motion.div>
      )}
      <motion.div variants={item} className="mt-5">
        <TopSetLine stats={stats} />
      </motion.div>
      {stats.muscles.length > 0 && (
        <motion.div variants={item} className="mt-5">
          <MuscleBar muscles={stats.muscles} />
        </motion.div>
      )}
      {stats.exercises.length > 0 && (
        <motion.div variants={item} className="mt-5">
          <ExerciseList stats={stats} />
        </motion.div>
      )}

      <motion.div variants={item} className="mt-5 space-y-2">
        <button
          type="button"
          onClick={() => setShareOpen(true)}
          className={primaryActionClass("brand")}
        >
          <Share2 className="h-5 w-5" aria-hidden /> Condividi
        </button>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="flex h-12 w-full items-center justify-center rounded-2xl text-sm font-semibold text-zinc-300 active:bg-white/5"
          >
            Torna alla home
          </button>
        )}
      </motion.div>

      <ShareWorkoutDialog sessionId={workout.id} open={shareOpen} onOpenChange={setShareOpen} daySessions={daySessions} />
    </motion.section>
  );
}
