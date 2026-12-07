"use client";

import { useRef } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useSessionStore } from "@/store/session-store";
import { buildActiveExercise, fetchExerciseHistory } from "@/lib/active-exercise";
import { sessionFromDraft } from "@/lib/session-draft";
import { useUIStore } from "@/store/ui-store";
import { useRouter } from "next/navigation";
import { toast } from "@/hooks/use-toast";
import type { ActiveExercise, ActiveSession, ServerActiveSession } from "@/types";
import { trackingOf } from "@/lib/tracking";
import { pairFromNotes } from "@/lib/superset";

/** Il server ha già un allenamento aperto: non è un errore, è una scelta da fare */
class ActiveWorkoutConflict extends Error {
  constructor(
    readonly info: { sessionId: string; startedAt: string; exerciseCount: number; doneSets: number }
  ) {
    super("Workout already in progress");
    this.name = "ActiveWorkoutConflict";
  }
}

/** Ricostruisce la sessione locale a partire da quella salvata sul server */
export function toLocalSession(workout: ServerActiveSession): ActiveSession {
  // La bozza contiene anche le serie non ancora spuntate: è la copia più fedele
  const fromDraft = sessionFromDraft(workout, workout.draft);
  if (fromDraft) return fromDraft;

  return {
    id: workout.id,
    startedAt: new Date(workout.startedAt),
    programDayId: workout.programDayId ?? undefined,
    exercises: workout.exercises.map((ex, idx) => ({
      id: `srv-${ex.id}`,
      exerciseId: ex.exerciseId,
      exerciseName: ex.exercise.name,
      exerciseNameIt: ex.exercise.nameIt,
      trackingType: trackingOf(ex.exercise.trackingType),
      orderIndex: ex.orderIndex ?? idx,
      restTimerSeconds: ex.restTimerSeconds ?? 90,
      sets: ex.sets.length
        ? ex.sets.map((set) => ({
            setNumber: set.setNumber,
            type: (set.type ?? "WORKING") as ActiveExercise["sets"][number]["type"],
            weight: set.weight ?? undefined,
            reps: set.reps ?? undefined,
            rpe: set.rpe ?? undefined,
            distance: set.distance ?? undefined,
            duration: set.duration ?? undefined,
            calories: set.calories ?? undefined,
            completed: true,
          }))
        : [{ setNumber: 1, type: "WORKING" as const, completed: false }],
    })),
  };
}

type PlanExerciseInput = {
  exerciseId: string;
  exerciseName: string;
  exerciseNameIt?: string | null;
  trackingType?: string;
  targetDistance?: number | null;
  targetDuration?: number | null;
  targetCalories?: number | null;
  restSeconds?: number;
  sets?: number;
  repsMin?: number;
  repsMax?: number;
  notes?: string;
};

type StartWorkoutInput = {
  workoutType?: string;
  templateId?: string;
  programDayId?: string;
  programDayName?: string;
  planDayIndex?: number;
};

export function useWorkoutSession() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { activeSession, startSession } = useSessionStore();
  const setWorkoutConflict = useUIStore((s) => s.setWorkoutConflict);
  const planExercisesRef = useRef<PlanExerciseInput[]>([]);

  const startMutation = useMutation({
    mutationFn: async (data: StartWorkoutInput) => {
      // programDayName / planDayIndex servono solo lato client
      const payload = {
        workoutType: data.workoutType,
        templateId: data.templateId,
        programDayId: data.programDayId,
      };
      const res = await fetch("/api/sessions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (res.status === 409) {
        const body = await res.json().catch(() => ({}));
        throw new ActiveWorkoutConflict({
          sessionId: body?.activeSession?.id ?? "",
          startedAt: body?.activeSession?.startedAt ?? new Date().toISOString(),
          exerciseCount: body?.activeSession?.exerciseCount ?? 0,
          doneSets: body?.activeSession?.doneSets ?? 0,
        });
      }
      if (!res.ok) throw new Error("Failed to start session");
      const session = await res.json();
      // Ultima volta di ogni esercizio (nello stesso giorno del piano, se c'è): precompila le serie
      const history = await fetchExerciseHistory(
        planExercisesRef.current.map((ex) => ex.exerciseId),
        data.programDayId
      );
      return { session, history };
    },
    onSuccess: ({ session, history }, variables) => {
      const now = Date.now();
      const exercises: ActiveExercise[] = planExercisesRef.current.map((ex, idx) =>
        buildActiveExercise(
          {
            id: `plan-${ex.exerciseId}-${now}-${idx}`,
            exerciseId: ex.exerciseId,
            exerciseName: ex.exerciseName,
            exerciseNameIt: ex.exerciseNameIt,
            trackingType: ex.trackingType,
            orderIndex: idx,
            restSeconds: ex.restSeconds,
            sets: ex.sets,
            repsMin: ex.repsMin,
            repsMax: ex.repsMax,
            targetDistance: ex.targetDistance,
            targetDuration: ex.targetDuration,
            targetCalories: ex.targetCalories,
            notes: ex.notes,
            fromPlan: true,
          },
          history[ex.exerciseId]
        )
      );
      startSession({
        id: session.id,
        startedAt: new Date(session.startedAt),
        // "Superset" nella nota del piano: la coppia è già pronta
        exercises: pairFromNotes(exercises),
        programDayId: variables.programDayId,
        programDayName: variables.programDayName,
      });
      planExercisesRef.current = [];
      router.push(`/workout/active`);
    },
    onError: (error, variables) => {
      if (error instanceof ActiveWorkoutConflict && error.info.sessionId) {
        // Allenamento già aperto (magari su un altro dispositivo): l'utente sceglie
        // se riprenderlo o scartarlo, invece di restare bloccato.
        setWorkoutConflict({
          ...error.info,
          retry: { data: variables as Record<string, unknown>, planExercises: planExercisesRef.current },
        });
        return;
      }
      toast({ title: "Errore", description: "Impossibile avviare l'allenamento", variant: "destructive" });
    },
  });

  const completeMutation = useMutation({
    /**
     * `endedAt`: chiusura a un orario passato (allenamento dimenticato aperto);
     * senza, l'allenamento finisce adesso.
     */
    mutationFn: async ({ sessionId, endedAt, estimate }: { sessionId: string; endedAt?: string; estimate?: boolean }) => {
      // Registra le serie compilate ma non spuntate: chiudere l'allenamento non
      // deve far perdere quello che hai inserito.
      const store = useSessionStore.getState();
      for (const ex of store.activeSession?.exercises ?? []) {
        store.confirmFilledSets(ex.id);
      }

      const { activeSession } = useSessionStore.getState();

      const exercises = (activeSession?.exercises ?? [])
        .map((ex, idx) => ({
          exerciseId: ex.exerciseId,
          orderIndex: ex.orderIndex ?? idx,
          restTimerSeconds: ex.restTimerSeconds,
          notes: ex.notes,
          // Si registra con quale esercizio (del catalogo) era in superset
          supersetWith: activeSession?.exercises.find((other) => other.id === ex.supersetWith)?.exerciseId,
          sets: ex.sets
            .filter((s) => s.completed)
            .map((s, setIndex) => ({
              // Numerazione compatta: le serie non fatte non lasciano buchi
              setNumber: setIndex + 1,
              type: s.type,
              weight: s.weight,
              reps: s.reps,
              rpe: s.rpe,
              distance: s.distance,
              duration: s.duration,
              calories: s.calories,
            })),
        }))
        // Si salva ciò che hai davvero fatto: solo gli esercizi con serie registrate.
        .filter((ex) => ex.sets.length > 0);

      const res = await fetch(`/api/sessions/${sessionId}/complete`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ exercises, ...(endedAt ? { endedAt } : {}), ...(estimate ? { estimate: true } : {}) }),
      });
      if (!res.ok) throw new Error("Failed to complete session");
      return res.json();
    },
    onSuccess: () => {
      // La sessione locale viene chiusa da chi mostra il riepilogo,
      // così il resoconto finale resta a schermo.
      queryClient.invalidateQueries({ queryKey: ["sessions"] });
      queryClient.invalidateQueries({ queryKey: ["analytics"] });
      queryClient.invalidateQueries({ queryKey: ["records"] });
      // Il server ha fatto avanzare il piano al giorno successivo
      queryClient.invalidateQueries({ queryKey: ["programs"] });
    },
    onError: () => {
      toast({ title: "Errore", description: "Impossibile salvare l'allenamento", variant: "destructive" });
    },
  });

  const startWorkout = (
    data?: StartWorkoutInput,
    planExercises?: PlanExerciseInput[]
  ) => {
    const { activeSession: current } = useSessionStore.getState();
    if (current) {
      toast({
        title: "Allenamento in corso",
        description: "Termina o abbandona l'allenamento attuale prima di iniziarne uno nuovo.",
        variant: "destructive",
      });
      return;
    }
    planExercisesRef.current = planExercises ?? [];
    setWorkoutConflict(null);
    startMutation.mutate(data ?? {});
  };

  return {
    activeSession,
    isLoading: startMutation.isPending,
    startWorkout,
    completeWorkout: completeMutation.mutateAsync,
    isCompleting: completeMutation.isPending,
  };
}

export function useRecentWorkouts() {
  return useQuery({
    queryKey: ["sessions"],
    queryFn: async () => {
      const res = await fetch("/api/sessions?limit=10");
      if (!res.ok) throw new Error("Failed to fetch sessions");
      return res.json();
    },
  });
}

export function useExerciseSearch(query: string, muscle?: string) {
  return useQuery({
    queryKey: ["exercises", query, muscle],
    queryFn: async () => {
      const params = new URLSearchParams();
      if (query) params.set("q", query);
      if (muscle) params.set("muscle", muscle);
      const res = await fetch(`/api/exercises?${params}`);
      if (!res.ok) throw new Error("Failed to search exercises");
      return res.json();
    },
    enabled: true,
    staleTime: 5 * 60 * 1000,
  });
}

export function useAnalyticsOverview() {
  return useQuery({
    queryKey: ["analytics", "overview"],
    queryFn: async () => {
      const res = await fetch("/api/analytics?type=overview");
      if (!res.ok) throw new Error("Failed to fetch analytics");
      return res.json();
    },
    staleTime: 5 * 60 * 1000,
  });
}

export function useDeleteWorkout() {
  const router = useRouter();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (sessionId: string) => {
      const res = await fetch(`/api/sessions/${sessionId}`, { method: "DELETE" });
      if (!res.ok) throw new Error("Failed to delete workout");
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["sessions"] });
      queryClient.invalidateQueries({ queryKey: ["analytics"] });
      router.push("/dashboard");
      toast({ title: "Allenamento eliminato" });
    },
    onError: () => {
      toast({ title: "Errore", description: "Impossibile eliminare l'allenamento", variant: "destructive" });
    },
  });
}

export function useCreateExercise() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (data: {
      name: string;
      nameIt?: string;
      primaryMuscle: string;
      muscleGroups: string[];
      category: string;
      equipment: string[];
    }) => {
      const res = await fetch("/api/exercises", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      if (!res.ok) throw new Error("Failed to create exercise");
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["exercises"] });
      toast({ title: "Esercizio creato!" });
    },
    onError: () => {
      toast({ title: "Errore", description: "Impossibile creare l'esercizio", variant: "destructive" });
    },
  });
}

export function useUpdateExercise() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...data }: {
      id: string;
      name: string;
      nameIt?: string;
      primaryMuscle: string;
      muscleGroups: string[];
      category: string;
      equipment: string[];
    }) => {
      const res = await fetch(`/api/exercises/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      if (!res.ok) throw new Error("Failed to update exercise");
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["exercises"] });
      toast({ title: "Esercizio aggiornato!" });
    },
    onError: () => {
      toast({ title: "Errore", description: "Impossibile aggiornare l'esercizio", variant: "destructive" });
    },
  });
}

export function useDeleteExercise() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const res = await fetch(`/api/exercises/${id}`, { method: "DELETE" });
      if (!res.ok) throw new Error("Failed to delete exercise");
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["exercises"] });
      toast({ title: "Esercizio eliminato" });
    },
    onError: () => {
      toast({ title: "Errore", description: "Impossibile eliminare l'esercizio", variant: "destructive" });
    },
  });
}

export function useHeatmapData(year: number, initialData?: Record<string, { volume: number }>) {
  return useQuery({
    queryKey: ["analytics", "heatmap", year],
    queryFn: async () => {
      const res = await fetch(`/api/analytics?type=heatmap&year=${year}`);
      if (!res.ok) throw new Error("Failed to fetch heatmap");
      return res.json();
    },
    staleTime: 10 * 60 * 1000,
    initialData,
  });
}

/**
 * Allenamento rimasto aperto sul server: permette di riprenderlo su questo
 * dispositivo oppure di scartarlo per iniziarne uno nuovo.
 */
export function useServerActiveSession() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const startSession = useSessionStore((s) => s.startSession);
  const activeSession = useSessionStore((s) => s.activeSession);

  const query = useQuery<ServerActiveSession | null>({
    queryKey: ["sessions", "active"],
    queryFn: async () => {
      const res = await fetch("/api/sessions/active");
      if (!res.ok) return null;
      return res.json();
    },
    staleTime: 30_000,
  });

  const resume = useMutation({
    mutationFn: async (sessionId?: string) => {
      const res = await fetch("/api/sessions/active");
      if (!res.ok) throw new Error("Failed to load active session");
      const workout: ServerActiveSession | null = await res.json();
      if (!workout || (sessionId && workout.id !== sessionId)) {
        throw new Error("Active session not found");
      }
      return workout;
    },
    onSuccess: (workout) => {
      startSession(toLocalSession(workout));
      router.push("/workout/active");
      toast({ title: "Allenamento ripreso", description: "Era rimasto aperto su questo account." });
    },
    onError: () => {
      queryClient.invalidateQueries({ queryKey: ["sessions", "active"] });
      toast({ title: "Errore", description: "Impossibile riprendere l'allenamento", variant: "destructive" });
    },
  });

  const discard = useMutation({
    mutationFn: async (sessionId: string) => {
      const res = await fetch(`/api/sessions/${sessionId}`, { method: "DELETE" });
      if (!res.ok) throw new Error("Failed to discard session");
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["sessions"] });
      queryClient.invalidateQueries({ queryKey: ["analytics"] });
    },
    onError: () => {
      toast({ title: "Errore", description: "Impossibile scartare l'allenamento", variant: "destructive" });
    },
  });

  return {
    // Sessione aperta sul server di cui questo dispositivo non ha copia locale
    orphanSession: !activeSession && query.data ? query.data : null,
    isLoading: query.isPending,
    resume,
    discard,
  };
}
