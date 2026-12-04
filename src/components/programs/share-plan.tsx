"use client";

import { useState } from "react";
import Link from "next/link";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Link2Off, Printer, Share2 } from "lucide-react";
import { toast } from "@/hooks/use-toast";

/**
 * Condivisione del piano: link di sola lettura (revocabile) e stampa o PDF.
 * Il link mostra solo il contenuto del piano, nessun dato personale.
 */
export function SharePlan({ programId, shareToken }: { programId: string; shareToken: string | null }) {
  const queryClient = useQueryClient();
  const [token, setToken] = useState(shareToken);

  const share = useMutation({
    mutationFn: async () => {
      const res = await fetch(`/api/programs/${programId}/share`, { method: "POST" });
      if (!res.ok) throw new Error("Link non creato");
      return (await res.json()) as { token: string; path: string };
    },
    onSuccess: async ({ token: created, path }) => {
      setToken(created);
      queryClient.invalidateQueries({ queryKey: ["programs", programId] });
      const url = `${window.location.origin}${path}`;
      try {
        if (navigator.share) await navigator.share({ title: "Il mio piano di allenamento", url });
        else {
          await navigator.clipboard.writeText(url);
          toast({ title: "Link copiato", description: "Chi lo apre vede il piano e può salvarlo." });
        }
      } catch {
        // condivisione annullata dall'utente
      }
    },
    onError: (e) => toast({ title: "Errore", description: e.message, variant: "destructive" }),
  });

  const revoke = useMutation({
    mutationFn: async () => {
      const res = await fetch(`/api/programs/${programId}/share`, { method: "DELETE" });
      if (!res.ok) throw new Error("Non riuscito");
    },
    onSuccess: () => {
      setToken(null);
      toast({ title: "Link disattivato", description: "Chi lo aveva non vede più il piano." });
    },
    onError: (e) => toast({ title: "Errore", description: e.message, variant: "destructive" }),
  });

  const button = "flex h-11 flex-1 items-center justify-center gap-2 rounded-2xl text-sm font-medium text-muted-foreground active:bg-muted";
  return (
    <div>
      <div className="flex gap-1">
        <button type="button" onClick={() => share.mutate()} disabled={share.isPending} className={button}>
          <Share2 className="h-4 w-4" aria-hidden /> {token ? "Condividi link" : "Condividi"}
        </button>
        <Link href={`/programs/${programId}/stampa`} className={button}>
          <Printer className="h-4 w-4" aria-hidden /> Stampa o PDF
        </Link>
      </div>
      {token && (
        <button
          type="button"
          onClick={() => revoke.mutate()}
          disabled={revoke.isPending}
          className="mx-auto flex h-10 items-center gap-1.5 px-3 text-xs text-muted-foreground active:bg-muted"
        >
          <Link2Off className="h-3.5 w-3.5" aria-hidden /> Link attivo · disattivalo
        </button>
      )}
    </div>
  );
}
