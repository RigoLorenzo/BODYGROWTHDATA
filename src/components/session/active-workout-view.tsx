"use client";

import { useEffect, useState, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useRouter } from "next/navigation";
import { useMutation } from "@tanstack/react-query";
import { useSessionStore, isFilledUnconfirmed } from "@/store/session-store";
import { useWorkoutSession } from "@/hooks/use-workout-session";
import { useSessionDraftSync } from "@/hooks/use-session-draft-sync";
import { useOnline } from "@/hooks/use-online";
import { readKeepAwake, useWakeLock } from "@/hooks/use-wake-lock";
import { Button } from "@/components/ui/button";
import { ExerciseCard } from "./exercise-card";
import { SupersetCard } from "./superset-card";
import { groupExercises } from "@/lib/superset";
import { ExerciseSelector } from "./exercise-selector";
import { cn, formatVolume } from "@/lib/utils";
import { calculateSessionVolume } from "@/lib/volume-calculator";
import { Plus, CheckCircle, X, WifiOff } from "lucide-react";
import { dismissAllToasts, toast } from "@/hooks/use-toast";
import type { ActiveSession } from "@/types";
import { buildActiveExercise, fetchExerciseHistory } from "@/lib/active-exercise";
import type { Prisma } from "@prisma/client";
import { formatDistance } from "@/lib/tracking";

type CompletedWorkout = Prisma.WorkoutSessionGetPayload<{
  include: {
    personalRecords: { include: { exercise: true } };
    exercises: { include: { exercise: true; sets: true } };
  };
}>;

interface Props {
  session: ActiveSession;
  /** Chiamata quando l'allenamento è stato salvato: la pagina mostra il riepilogo */
  onCompleted: (workout: CompletedWorkout) => void;
}

/** Prossimo esercizio con serie ancora da fare dopo quello indicato */
function nextPendingExercise(exercises: ActiveSession["exercises"], afterId: string) {
  const start = exercises.findIndex((ex) => ex.id === afterId);
  return exercises.slice(start + 1).find((ex) => ex.sets.some((s) => !s.completed));
}

/**
 * Tendine degli esercizi: all'avvio sono tutte chiuse, così vedi la seduta
 * a colpo d'occhio. Finito un esercizio si apre il successivo.
 */
function useExpandedExercises() {
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(() => new Set());

  const toggle = useCallback((id: string) => {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const openNextAfter = useCallback((id: string) => {
    const exercises = useSessionStore.getState().activeSession?.exercises ?? [];
    const found = nextPendingExercise(exercises, id);
    if (!found) return;
    // Un superset si apre dal suo primo esercizio, anche se è il secondo ad avere serie da fare
    const partner = found.supersetWith ? exercises.find((ex) => ex.id === found.supersetWith) : undefined;
    const next = partner && exercises.indexOf(partner) < exercises.indexOf(found) ? partner : found;
    if (next.id === id || next.supersetWith === id) return;
    setExpanded((prev) => new Set(prev).add(next.id));
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    setTimeout(() => {
      const el = document.querySelector(`[data-exercise-card="${CSS.escape(next.id)}"]`);
      el?.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "start" });
    }, 450);
  }, []);

  const open = useCallback((id: string) => setExpanded((prev) => new Set(prev).add(id)), []);

  return { expanded, toggle, open, openNextAfter };
}

/** Minuti trascorsi: si aggiorna da solo senza ridisegnare la lista esercizi */
function ElapsedMinutes({ startedAt }: { startedAt: Date }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(id);
  }, []);
  const minutes = Math.max(0, Math.floor((now - new Date(startedAt).getTime()) / 60_000));
  return <>{minutes} min</>;
}

export function ActiveWorkoutView({ session, onCompleted }: Props) {
  const router = useRouter();
  const addExercise = useSessionStore((s) => s.addExercise);
  const endSession = useSessionStore((s) => s.endSession);
  const { completeWorkout, isCompleting } = useWorkoutSession();
  useSessionDraftSync();
  const online = useOnline();
  const [keepAwake] = useState(readKeepAwake);
  useWakeLock(keepAwake);
  const [showExerciseSelector, setShowExerciseSelector] = useState(false);
  const [showFinishConfirm, setShowFinishConfirm] = useState(false);
  const [showAbandonConfirm, setShowAbandonConfirm] = useState(false);
  const { expanded, toggle: toggleExercise, open: openExercise, openNextAfter } = useExpandedExercises();

  const abandonMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch(`/api/sessions/${session.id}`, { method: "DELETE" });
      if (!res.ok) throw new Error("Failed to abandon");
    },
    onSuccess: () => {
      endSession();
      router.replace("/dashboard");
      toast({ title: "Allenamento abbandonato" });
    },
    onError: () => {
      toast({ title: "Errore", description: "Impossibile abbandonare l'allenamento", variant: "destructive" });
    },
  });

  const allSets = session.exercises.flatMap((ex) => ex.sets);
  const doneSets = allSets.filter((s) => s.completed).length;
  // Senza pesi (SkiErg, slitta) nell'intestazione vanno i metri al posto dei kg
  const totalMeters = session.exercises
    .filter((ex) => ex.trackingType === "DISTANCE_TIME" || ex.trackingType === "WEIGHT_DISTANCE")
    .reduce((sum, ex) => sum + ex.sets.filter((s) => s.completed).reduce((acc, s) => acc + (s.distance ?? 0), 0), 0);
  const totalVolume = calculateSessionVolume(
    session.exercises.map((ex) => ({ sets: ex.sets.filter((s) => s.completed) }))
  );

  const handleAddExercise = useCallback(
    async (exercise: { id: string; name: string; nameIt?: string | null; trackingType?: string }) => {
      setShowExerciseSelector(false);
      // Stesse serie (e stessi pesi) dell'ultima volta, se l'hai già fatto
      const history = await fetchExerciseHistory([exercise.id], session.programDayId);
      const id = `ex-${Date.now()}`;
      addExercise(
        buildActiveExercise(
          {
            id,
            exerciseId: exercise.id,
            exerciseName: exercise.name,
            exerciseNameIt: exercise.nameIt,
            trackingType: exercise.trackingType,
            orderIndex: session.exercises.length,
          },
          history[exercise.id]
        )
      );
      // Appena aggiunto lo vuoi compilare: si apre già
      openExercise(id);
    },
    [addExercise, session.exercises.length, session.programDayId, openExercise]
  );

  const doComplete = async () => {
    if (!navigator.onLine) {
      toast({
        title: "Sei offline",
        description: "L'allenamento è al sicuro sul telefono: premi Fine quando torna la connessione.",
        variant: "destructive",
      });
      return;
    }
    try {
      const data = await completeWorkout({ sessionId: session.id });
      dismissAllToasts();
      onCompleted(data as CompletedWorkout);
    } catch {
      toast({
        title: "Salvataggio non riuscito",
        description: "Nessun dato perso: riprova tra qualche secondo.",
        variant: "destructive",
      });
    }
  };

  // Serie che verrebbero registrate e serie lasciate a metà
  const savedSets = allSets.filter((s) => s.completed || isFilledUnconfirmed(s)).length;
  const pendingSets = allSets.length - savedSets;

  // "Fine" diventa l'azione principale solo quando la seduta è davvero finita
  const allDone = savedSets > 0 && pendingSets === 0;
  const progress = allSets.length > 0 ? doneSets / allSets.length : 0;

  /** Chiusura in un tocco solo se è tutto fatto: niente fine allenamento per sbaglio */
  const handleFinish = () => {
    if (pendingSets > 0 || savedSets === 0) {
      setShowFinishConfirm(true);
      return;
    }
    doComplete();
  };

  return (
    <div className="bg-background pb-8">
      {/* Header: fondo pieno, niente blur, così lo scroll resta fluido sui telefoni */}
      <div className="sticky top-safe z-30 bg-background border-b border-border/60">
        <div className="container max-w-2xl mx-auto px-3 py-2 flex items-center gap-2">
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="Abbandona allenamento"
            onClick={() => setShowAbandonConfirm(true)}
            className="text-muted-foreground h-11 w-11 shrink-0"
          >
            <X className="h-4 w-4" />
          </Button>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-semibold truncate">{session.programDayName ?? "Allenamento libero"}</p>
            <p className="text-xs text-muted-foreground tabular-nums truncate">
              <span className="font-semibold text-foreground">
                {doneSets}/{allSets.length}
              </span>{" "}
              serie · {totalVolume > 0 || totalMeters === 0 ? formatVolume(totalVolume) : formatDistance(totalMeters)} ·{" "}
              <ElapsedMinutes startedAt={session.startedAt} />
            </p>
          </div>
          <Button
            size="sm"
            variant={allDone ? "default" : "outline"}
            className={cn(
              "h-11 px-4 shrink-0 transition-colors",
              allDone ? "bg-success text-success-foreground hover:bg-success/90" : "text-muted-foreground"
            )}
            onClick={handleFinish}
            disabled={isCompleting}
          >
            {allDone && <CheckCircle className="h-4 w-4 mr-1.5" />}
            {isCompleting ? "Salvataggio..." : "Fine"}
          </Button>
        </div>
        {/* Avanzamento della seduta: si aggiorna solo quando spunti una serie */}
        <div
          className="h-1 bg-muted"
          role="progressbar"
          aria-label="Serie completate"
          aria-valuemin={0}
          aria-valuemax={allSets.length}
          aria-valuenow={doneSets}
        >
          <div className="h-full bg-brand transition-[width] duration-300" style={{ width: `${progress * 100}%` }} />
        </div>
        {!online && (
          <p className="flex items-center justify-center gap-1.5 bg-amber-500/15 px-3 py-1.5 text-xs font-medium text-amber-700 dark:text-amber-400">
            <WifiOff className="h-3.5 w-3.5" />
            Offline: continua pure, le serie restano sul telefono
          </p>
        )}
      </div>

      {/* Exercise list */}
      <div className="container max-w-2xl mx-auto px-3 py-3 space-y-3">
        {/* Le coppie in superset sono un blocco solo, con le serie alternate */}
        {groupExercises(session.exercises).map((group, i, groups) =>
          group.kind === "superset" ? (
            <SupersetCard
              key={group.first.id}
              first={group.first}
              second={group.second}
              expanded={expanded.has(group.first.id)}
              onToggle={toggleExercise}
              onFinished={openNextAfter}
            />
          ) : (
            <ExerciseCard
              key={group.exercise.id}
              exercise={group.exercise}
              expanded={expanded.has(group.exercise.id)}
              onToggle={toggleExercise}
              onFinished={openNextAfter}
              // Si può fare superset con il successivo se quello non è già in coppia
              canLinkNext={groups[i + 1]?.kind === "single"}
            />
          )
        )}

        {session.exercises.length === 0 && (
          <div className="text-center py-16 text-muted-foreground">
            <p className="text-lg font-medium mb-2">Nessun esercizio</p>
            <p className="text-sm">Aggiungi il primo esercizio per iniziare</p>
          </div>
        )}

        <Button
          variant="outline"
          className="w-full h-11 border-dashed"
          onClick={() => setShowExerciseSelector(true)}
        >
          <Plus className="h-4 w-4 mr-2" />
          Aggiungi Esercizio
        </Button>
      </div>

      {/* Exercise Selector */}
      <AnimatePresence>
        {showExerciseSelector && (
          <ExerciseSelector
            onSelect={handleAddExercise}
            onClose={() => setShowExerciseSelector(false)}
          />
        )}
      </AnimatePresence>

      {/* Finish confirm */}
      <AnimatePresence>
        {showFinishConfirm && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-black/60 flex items-end sm:items-center justify-center p-4"
            onClick={() => setShowFinishConfirm(false)}
          >
            <motion.div
              initial={{ y: 50 }}
              animate={{ y: 0 }}
              exit={{ y: 50 }}
              className="bg-card border border-border rounded-2xl p-6 w-full max-w-sm"
              onClick={(e) => e.stopPropagation()}
            >
              <h3 className="font-bold text-lg mb-2">Terminare l&apos;allenamento?</h3>
              <p className="text-sm text-muted-foreground mb-4">
                {savedSets === 0
                  ? "Non hai registrato nessuna serie: l'allenamento verrà salvato vuoto."
                  : `Hai fatto ${savedSets} serie su ${allSets.length}. Le ${pendingSets} non spuntate non verranno registrate.`}
              </p>
              <div className="flex gap-3">
                <Button variant="outline" className="h-12 flex-1" onClick={() => setShowFinishConfirm(false)}>
                  Continua
                </Button>
                <Button
                  className="h-12 flex-1 bg-success text-success-foreground hover:bg-success/90"
                  onClick={() => {
                    setShowFinishConfirm(false);
                    doComplete();
                  }}
                >
                  Termina e salva
                </Button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Abandon confirm */}
      <AnimatePresence>
        {showAbandonConfirm && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-black/60 flex items-end sm:items-center justify-center p-4"
            onClick={() => setShowAbandonConfirm(false)}
          >
            <motion.div
              initial={{ y: 50 }}
              animate={{ y: 0 }}
              exit={{ y: 50 }}
              className="bg-card border border-border rounded-2xl p-6 w-full max-w-sm"
              onClick={(e) => e.stopPropagation()}
            >
              <h3 className="font-bold text-lg mb-2">Abbandonare l&apos;allenamento?</h3>
              <p className="text-sm text-muted-foreground mb-4">
                I progressi non verranno salvati. Sei sicuro?
              </p>
              <div className="flex gap-3">
                <Button variant="outline" className="flex-1" onClick={() => setShowAbandonConfirm(false)}>
                  Continua
                </Button>
                <Button
                  variant="destructive"
                  className="flex-1"
                  disabled={abandonMutation.isPending}
                  onClick={() => abandonMutation.mutate()}
                >
                  {abandonMutation.isPending ? "Uscita..." : "Abbandona"}
                </Button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
