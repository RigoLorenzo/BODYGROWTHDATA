"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { Loader2, Trash2 } from "lucide-react";
import { toast } from "@/hooks/use-toast";
import { DELETE_CONFIRMATION, PRIVACY_SETTINGS_PATH } from "@/lib/legal";

/** Cosa sparisce davvero (api/user/data): l'elenco evita sorprese sui dati di salute */
const DELETED = [
  "allenamenti, serie e record",
  "corse e piano attivo",
  "misure corporee",
  "dati di benessere e sonno dell'orologio",
  "conversazioni con il Coach",
];

/**
 * Elimina i dati di allenamento lasciando l'account: si vede cosa si perde,
 * si può scaricare prima una copia e si conferma scrivendo una parola.
 */
export function DeleteTrainingData() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);

  const remove = async () => {
    setBusy(true);
    const res = await fetch("/api/user/data", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ confirm: text.trim() }),
    }).catch(() => null);
    setBusy(false);
    if (!res?.ok) {
      toast({ title: "Eliminazione non riuscita", description: "Riprova tra poco.", variant: "destructive" });
      return;
    }
    setOpen(false);
    setText("");
    // Le schermate non devono mostrare i dati appena eliminati
    await queryClient.invalidateQueries();
    router.refresh();
    toast({ title: "Dati eliminati", description: "L'account resta attivo." });
  };

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex min-h-16 w-full items-center gap-3 px-4 py-3 text-left active:bg-muted/50"
      >
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-red-500/10 text-red-600 dark:text-red-400">
          <Trash2 className="h-[18px] w-[18px]" aria-hidden />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-semibold text-red-600 dark:text-red-400">Elimina i dati di allenamento</span>
          <span className="block text-xs text-muted-foreground">L&apos;account resta attivo</span>
        </span>
      </button>
    );
  }

  return (
    <div className="space-y-3 p-4">
      <p className="text-sm font-semibold">Verranno eliminati per sempre:</p>
      <ul className="list-disc space-y-0.5 pl-5 text-sm text-muted-foreground">
        {DELETED.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
      <p className="text-sm">
        Non si può annullare.{" "}
        <Link href={PRIVACY_SETTINGS_PATH} className="font-semibold underline underline-offset-2">
          Scarica prima i tuoi dati
        </Link>
      </p>
      <label className="block text-sm">
        Scrivi <strong>{DELETE_CONFIRMATION}</strong> per confermare
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          autoCapitalize="characters"
          autoComplete="off"
          className="mt-1 h-11 w-full rounded-xl border border-border bg-background px-3 text-base"
        />
      </label>
      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => {
            setOpen(false);
            setText("");
          }}
          className="h-11 flex-1 rounded-xl bg-muted text-sm font-semibold"
        >
          Annulla
        </button>
        <button
          type="button"
          onClick={remove}
          disabled={text.trim() !== DELETE_CONFIRMATION || busy}
          className="flex h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-red-600 text-sm font-semibold text-white disabled:opacity-40"
        >
          {busy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />} Elimina
        </button>
      </div>
    </div>
  );
}
