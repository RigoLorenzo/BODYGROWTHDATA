"use client";

import { useState } from "react";
import Link from "next/link";
import { Loader2, Sparkles } from "lucide-react";
import { PRIVACY_PATH } from "@/lib/legal";

/** Consenso all'invio dei dati all'AI, chiesto sul momento (es. prima di leggere un piano) */
export function AiConsentPrompt({ onAccepted, onCancel }: { onAccepted: () => void; onCancel: () => void }) {
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);

  const accept = async () => {
    setSaving(true);
    setFailed(false);
    const res = await fetch("/api/user/consent", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ scope: "coach", granted: true }),
    }).catch(() => null);
    setSaving(false);
    if (res?.ok) onAccepted();
    else setFailed(true);
  };

  return (
    <div className="space-y-4 rounded-3xl bg-card p-5 ring-1 ring-border/60">
      <div className="flex items-center gap-2">
        <Sparkles className="h-5 w-5" aria-hidden />
        <h2 className="font-semibold">Serve il tuo consenso</h2>
      </div>
      <p className="text-sm text-muted-foreground">
        Il file viene letto dall&apos;AI di Anthropic (Claude), che lo tratta per nostro conto e non lo usa per addestrare i suoi
        modelli. Lo stesso consenso vale per il Coach e puoi revocarlo in Impostazioni › Privacy e dati.{" "}
        <Link href={PRIVACY_PATH} className="underline">
          Informativa
        </Link>
      </p>
      {failed && (
        <p role="alert" className="text-sm text-destructive-strong">
          Non riuscito. Controlla la connessione e riprova.
        </p>
      )}
      <button
        type="button"
        onClick={accept}
        disabled={saving}
        className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-foreground text-sm font-semibold text-background disabled:opacity-50"
      >
        {saving && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
        Acconsento e continua
      </button>
      <button type="button" onClick={onCancel} className="h-11 w-full text-sm text-muted-foreground">
        Non ora
      </button>
    </div>
  );
}
