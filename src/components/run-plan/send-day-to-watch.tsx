"use client";

import { useRouter } from "next/navigation";
import { Loader2, Watch } from "lucide-react";
import { toast } from "@/hooks/use-toast";
import type { RunWorkout } from "@/lib/run-workout";
import { localDateKey, useCreatePlannedRun, usePlannedRuns } from "./queries";

/**
 * Giorno di corsa del piano → allenamento di oggi pronto per l'orologio.
 * Se è già stato preparato oggi si riapre quello, senza doppioni.
 */
export function SendDayToWatch({ name, run, className }: { name: string; run: RunWorkout; className?: string }) {
  const router = useRouter();
  const { data } = usePlannedRuns();
  const create = useCreatePlannedRun();
  const today = localDateKey();

  const open = () => {
    const existing = data?.find((p) => p.date === today && p.name === name);
    if (existing) return router.push(`/run/plan/${existing.id}?invia=1`);
    create.mutate(
      { date: today, name, workout: run },
      {
        onSuccess: (planned) => router.push(`/run/plan/${planned.id}?invia=1`),
        onError: (e) => toast({ title: "Non riuscito", description: e.message, variant: "destructive" }),
      }
    );
  };

  return (
    <button type="button" onClick={open} disabled={create.isPending} className={className}>
      {create.isPending ? <Loader2 className="h-5 w-5 animate-spin" aria-hidden /> : <Watch className="h-5 w-5" aria-hidden />}
      Invia all&apos;orologio
    </button>
  );
}
