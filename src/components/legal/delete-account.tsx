"use client";

import { useState } from "react";
import { signOut } from "next-auth/react";
import { Loader2, Trash2 } from "lucide-react";
import { toast } from "@/hooks/use-toast";
import { DELETE_CONFIRMATION } from "@/lib/legal";

/** Eliminazione definitiva: si conferma scrivendo una parola, poi si esce */
export function DeleteAccount() {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);

  const remove = async () => {
    setBusy(true);
    const res = await fetch("/api/user/account", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ confirm: text.trim() }),
    }).catch(() => null);
    if (!res?.ok) {
      setBusy(false);
      toast({ title: "Eliminazione non riuscita", description: "Riprova tra poco.", variant: "destructive" });
      return;
    }
    await signOut({ callbackUrl: "/login" });
  };

  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-red-500/10 text-sm font-semibold text-red-600 dark:text-red-400">
        <Trash2 className="h-4 w-4" aria-hidden /> Elimina account e dati
      </button>
    );
  }

  return (
    <div className="space-y-3 rounded-2xl bg-red-500/10 p-4">
      <p className="text-sm">
        Cancelliamo per sempre account, allenamenti, piani, dati sulla salute e conversazioni con il Coach. Non si può
        annullare. Se vuoi una copia, scarica prima i tuoi dati.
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
        <button type="button" onClick={() => setOpen(false)} className="h-11 flex-1 rounded-xl bg-muted text-sm font-semibold">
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
