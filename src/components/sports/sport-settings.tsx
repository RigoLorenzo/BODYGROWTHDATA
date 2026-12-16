"use client";

import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "@/hooks/use-toast";
import type { Sport } from "@/lib/sports";
import { SportPicker } from "./sport-picker";
import { useSaveSports, useSports } from "./use-sports";

/** Sport dalle Impostazioni: si salva a ogni tocco */
export function SportSettings() {
  const { data: sports, isLoading } = useSports();
  const save = useSaveSports();

  const change = (next: Sport[]) =>
    save.mutate(next, {
      onError: () => toast({ title: "Non salvato", description: "Controlla la connessione e riprova.", variant: "destructive" }),
    });

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">
        Scegli gli sport che pratichi: nel Riepilogo di Fitness trovi una scheda per ognuno, con i numeri che contano (km e passo
        per la corsa, peso sollevato per la palestra, corsa e stazioni per Hyrox…). Senza scelta, l&apos;app mostra gli sport che
        hai registrato. I dati restano sempre tutti.
      </p>
      {isLoading || !sports ? (
        <Skeleton className="h-80 rounded-2xl" />
      ) : (
        <SportPicker value={save.isPending && save.variables ? save.variables : sports} onChange={change} />
      )}
    </div>
  );
}
