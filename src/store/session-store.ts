import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import type { ActiveSession, ActiveExercise, ActiveSet } from "@/types";
import { linkWithNext, unlink, withSupersetTag } from "@/lib/superset";

interface SessionState {
  activeSession: ActiveSession | null;
  isSessionPanelOpen: boolean;

  // Session actions
  startSession: (session: ActiveSession) => void;
  endSession: () => void;

  // Exercise actions
  addExercise: (exercise: ActiveExercise) => void;
  removeExercise: (exerciseId: string) => void;
  /** Sostituisce l'esercizio (es. macchina occupata) mantenendo posizione e obiettivi */
  replaceExercise: (exerciseId: string, replacement: ActiveExercise) => void;
  reorderExercises: (exercises: ActiveExercise[]) => void;
  /** Nota dell'esercizio (vuota: nessuna nota) */
  setExerciseNotes: (exerciseId: string, notes: string) => void;
  /** Superset con l'esercizio successivo: serie alternate; l'etichetta va nella nota del primo */
  linkSuperset: (exerciseId: string) => void;
  /** Scioglie il superset: i due esercizi tornano separati */
  unlinkSuperset: (exerciseId: string) => void;

  // Set actions
  addSet: (exerciseId: string, set: ActiveSet) => void;
  updateSet: (exerciseId: string, setIndex: number, updates: Partial<ActiveSet>) => void;
  removeSet: (exerciseId: string, setIndex: number) => void;
  /** Rimette una serie eliminata al suo posto (Annulla) */
  insertSet: (exerciseId: string, setIndex: number, set: ActiveSet) => void;
  /** Spunta la serie come fatta e propone gli stessi valori alle successive ancora da fare */
  completeSet: (exerciseId: string, setIndex: number) => void;
  /** Toglie la spunta: la serie torna da fare e non viene registrata */
  uncompleteSet: (exerciseId: string, setIndex: number) => void;

  /** Conferma le serie compilate ma non ancora spuntate */
  confirmFilledSets: (exerciseId: string) => void;

  // UI
  setSessionPanelOpen: (open: boolean) => void;
}

type SessionUpdater = (session: ActiveSession) => ActiveSession;

const mapExercise = (
  session: ActiveSession,
  exerciseId: string,
  fn: (ex: ActiveExercise) => ActiveExercise
): ActiveSession => ({
  ...session,
  exercises: session.exercises.map((ex) => (ex.id === exerciseId ? fn(ex) : ex)),
});

const mapSet = (ex: ActiveExercise, setIndex: number, fn: (s: ActiveSet) => ActiveSet): ActiveExercise => ({
  ...ex,
  sets: ex.sets.map((s, i) => (i === setIndex ? fn(s) : s)),
});

/** Serie con dati inseriti dall'utente ma non ancora spuntata */
const hasValues = (s: ActiveSet) =>
  s.weight != null || s.reps != null || s.distance != null || s.duration != null || s.calories != null;

export const isFilledUnconfirmed = (s: ActiveSet) => !s.completed && !s.prefilled && hasValues(s);

/** Serie da fare con valori solo proposti (o vuota): può seguire la serie precedente */
const isSuggestionOrEmpty = (s: ActiveSet) => !s.completed && (s.prefilled || !hasValues(s));

export const useSessionStore = create<SessionState>()(
  persist(
    (set) => {
      const update = (fn: SessionUpdater) =>
        set((state) => (state.activeSession ? { activeSession: fn(state.activeSession) } : state));

      return {
        activeSession: null,
        isSessionPanelOpen: false,

        startSession: (session) => set({ activeSession: session, isSessionPanelOpen: true }),

        endSession: () => set({ activeSession: null, isSessionPanelOpen: false }),

        addExercise: (exercise) =>
          update((session) => ({ ...session, exercises: [...session.exercises, exercise] })),

        removeExercise: (exerciseId) =>
          update((session) => ({
            ...session,
            exercises: session.exercises.filter((e) => e.id !== exerciseId),
          })),

        replaceExercise: (exerciseId, replacement) =>
          update((session) => mapExercise(session, exerciseId, () => ({ ...replacement, id: exerciseId }))),

        reorderExercises: (exercises) => update((session) => ({ ...session, exercises })),

        setExerciseNotes: (exerciseId, notes) =>
          update((session) => mapExercise(session, exerciseId, (ex) => ({ ...ex, notes }))),

        linkSuperset: (exerciseId) =>
          update((session) => {
            const linked = linkWithNext(session.exercises, exerciseId);
            if (!linked) return session;
            return {
              ...session,
              exercises: linked.map((ex) => (ex.id === exerciseId ? { ...ex, notes: withSupersetTag(ex.notes, true) } : ex)),
            };
          }),

        unlinkSuperset: (exerciseId) =>
          update((session) => {
            const partner = session.exercises.find((ex) => ex.id === exerciseId)?.supersetWith;
            return {
              ...session,
              exercises: unlink(session.exercises, exerciseId).map((ex) =>
                ex.id === exerciseId || ex.id === partner ? { ...ex, notes: withSupersetTag(ex.notes, false) } : ex
              ),
            };
          }),

        addSet: (exerciseId, newSet) =>
          update((session) => mapExercise(session, exerciseId, (ex) => ({ ...ex, sets: [...ex.sets, newSet] }))),

        updateSet: (exerciseId, setIndex, updates) =>
          update((session) => {
            // Se un valore arriva dall'utente, la serie non è più un suggerimento
            const touched =
              (["weight", "reps", "distance", "duration", "calories"] as const).some((k) => k in updates) &&
              updates.prefilled === undefined
                ? { prefilled: false }
                : {};
            return mapExercise(session, exerciseId, (ex) =>
              mapSet(ex, setIndex, (s) => ({ ...s, ...updates, ...touched }))
            );
          }),

        insertSet: (exerciseId, setIndex, restored) =>
          update((session) =>
            mapExercise(session, exerciseId, (ex) => {
              const sets = [...ex.sets];
              sets.splice(Math.min(setIndex, sets.length), 0, restored);
              return { ...ex, sets: sets.map((s, i) => ({ ...s, setNumber: i + 1 })) };
            })
          ),

        removeSet: (exerciseId, setIndex) =>
          update((session) =>
            mapExercise(session, exerciseId, (ex) => ({
              ...ex,
              sets: ex.sets
                .filter((_, i) => i !== setIndex)
                .map((s, i) => ({ ...s, setNumber: i + 1 })),
            }))
          ),

        completeSet: (exerciseId, setIndex) =>
          update((session) =>
            mapExercise(session, exerciseId, (ex) => {
              const done = { ...ex.sets[setIndex], completed: true, prefilled: false, completedAt: new Date().toISOString() };
              // Le serie successive ancora da fare ripartono dai valori appena fatti,
              // così non si riscrive tutto ogni volta. Vale anche per quelle
              // precompilate dallo storico; quelle toccate a mano restano come sono.
              return {
                ...ex,
                sets: ex.sets.map((s, i) => {
                  if (i === setIndex) return done;
                  if (i > setIndex && isSuggestionOrEmpty(s)) {
                    return {
                      ...s,
                      weight: done.weight,
                      reps: done.reps,
                      distance: done.distance,
                      duration: done.duration,
                      calories: done.calories,
                      prefilled: true,
                    };
                  }
                  return s;
                }),
              };
            })
          ),

        uncompleteSet: (exerciseId, setIndex) =>
          update((session) =>
            mapExercise(session, exerciseId, (ex) =>
              // I valori restano come proposta: a fine allenamento non vengono
              // registrati finché non la spunti di nuovo o li modifichi.
              mapSet(ex, setIndex, (s) => ({ ...s, completed: false, prefilled: true, completedAt: undefined }))
            )
          ),

        /**
         * Conferma le serie che l'utente ha compilato ma non ha spuntato.
         * Le serie solo suggerite (copiate dalla precedente o tolte dalla spunta)
         * restano fuori: i dati non inseriti non vengono mai registrati.
         */
        confirmFilledSets: (exerciseId) =>
          update((session) =>
            mapExercise(session, exerciseId, (ex) => ({
              ...ex,
              sets: ex.sets.map((s) =>
                isFilledUnconfirmed(s) ? { ...s, completed: true, completedAt: s.completedAt ?? new Date().toISOString() } : s
              ),
            }))
          ),

        setSessionPanelOpen: (open) => set({ isSessionPanelOpen: open }),
      };
    },
    {
      name: "bodygrowth-session",
      version: 3,
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({ activeSession: state.activeSession }),
      // Le versioni precedenti cronometravano recuperi e fasi: si tengono solo
      // esercizi e serie, così un allenamento in corso sopravvive all'aggiornamento.
      migrate: (persisted) => {
        const state = persisted as { activeSession?: (ActiveSession & Record<string, unknown>) | null };
        if (state?.activeSession) {
          const { id, startedAt, exercises, programDayId, programDayName } = state.activeSession;
          state.activeSession = { id, startedAt, exercises, programDayId, programDayName };
        }
        return state as never;
      },
    }
  )
);
