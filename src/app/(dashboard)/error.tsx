"use client";

import Link from "next/link";
import { useEffect } from "react";
import { RotateCw } from "lucide-react";
import { PrimaryAction } from "@/components/ui/primary-action";

/**
 * Una pagina non si è caricata (rete assente o errore del server): si dice
 * cosa è successo e si offre di riprovare, invece di una pagina bianca.
 */
export default function DashboardError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    // Solo il riferimento: il messaggio può contenere dettagli del server
    if (error.digest) console.error("Errore della pagina", error.digest);
  }, [error.digest]);

  return (
    <div className="container mx-auto max-w-xl px-4 pb-6 pt-10">
      <h1 className="font-display text-3xl font-bold uppercase">Pagina non caricata</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        Controlla la connessione e riprova. I dati già salvati non sono stati toccati.
      </p>
      <div className="mt-6 space-y-2">
        <PrimaryAction onClick={reset}>
          <RotateCw className="h-5 w-5" aria-hidden /> Riprova
        </PrimaryAction>
        <Link
          href="/dashboard"
          className="flex min-h-12 w-full items-center justify-center rounded-2xl text-sm font-semibold text-muted-foreground active:bg-muted"
        >
          Torna alla Home
        </Link>
      </div>
    </div>
  );
}
