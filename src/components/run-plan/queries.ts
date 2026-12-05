"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { PlannedRunView } from "@/lib/run/planned";
import type { RunWorkout } from "@/lib/run-workout";

export type { PlannedRunView };

/** Sotto la chiave "runs": si aggiornano insieme alle corse (sincronizzazione compresa) */
const KEY = ["runs", "planned"] as const;

async function getJson<T>(url: string): Promise<T> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Errore ${res.status}`);
  return res.json();
}

export const usePlannedRuns = () =>
  useQuery<PlannedRunView[]>({ queryKey: KEY, queryFn: () => getJson("/api/planned-runs"), staleTime: 30_000 });

export const usePlannedRun = (id: string) =>
  useQuery<PlannedRunView>({ queryKey: [...KEY, id], queryFn: () => getJson(`/api/planned-runs/${id}`) });

export function useCreatePlannedRun() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: { date: string; workout: RunWorkout; name?: string | null }) => {
      const res = await fetch("/api/planned-runs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
      });
      if (!res.ok) throw new Error("Non riuscito a salvare l'allenamento");
      return (await res.json()) as PlannedRunView;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: KEY }),
  });
}

export function useDeletePlannedRun() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const res = await fetch(`/api/planned-runs/${id}`, { method: "DELETE" });
      if (!res.ok) throw new Error("Non riuscito a eliminare l'allenamento");
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: KEY }),
  });
}

/** "2026-12-05" del giorno locale, con uno spostamento in giorni */
export function localDateKey(offsetDays = 0, from = new Date()): string {
  const d = new Date(from);
  d.setDate(d.getDate() + offsetDays);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** "Oggi", "Domani", "Ieri" o "sab 7 dic" */
export function dayLabel(key: string, today = localDateKey()): string {
  if (key === today) return "Oggi";
  if (key === localDateKey(1)) return "Domani";
  if (key === localDateKey(-1)) return "Ieri";
  return new Date(`${key}T12:00:00`).toLocaleDateString("it-IT", { weekday: "short", day: "numeric", month: "short" });
}
