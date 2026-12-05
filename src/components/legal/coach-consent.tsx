"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Loader2, Lock, MessageSquare, ShieldCheck, Sparkles } from "lucide-react";
import { toast } from "@/hooks/use-toast";
import { PRIVACY_PATH } from "@/lib/legal";

const POINTS = [
  {
    icon: MessageSquare,
    title: "Cosa inviamo",
    text: "Il tuo messaggio e i dati che servono a risponderti: profilo e preferenze, piano, allenamenti, corse e, se collegati, sonno e battito.",
  },
  {
    icon: Sparkles,
    title: "A chi",
    text: "Ad Anthropic, che fornisce l'AI del Coach (Claude). Tratta i dati per nostro conto e non li usa per addestrare i suoi modelli.",
  },
  {
    icon: Lock,
    title: "Quando",
    text: "Solo quando scrivi al Coach, quando carichi un piano da file o, se lo attivi, per il check-in settimanale. Puoi revocare il consenso in Impostazioni › Privacy e dati.",
  },
];

/** Prima del Coach: consenso separato e facoltativo all'invio dei dati ad Anthropic */
export function CoachConsent() {
  const router = useRouter();
  const [saving, setSaving] = useState(false);

  const accept = async () => {
    setSaving(true);
    const res = await fetch("/api/user/consent", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ scope: "coach", granted: true }),
    }).catch(() => null);
    if (!res?.ok) {
      setSaving(false);
      toast({ title: "Non riuscito", description: "Controlla la connessione e riprova.", variant: "destructive" });
      return;
    }
    router.refresh();
  };

  return (
    <div className="container mx-auto max-w-xl space-y-5 px-4 pb-6 pt-3">
      <div>
        <h1 className="font-display text-3xl font-bold uppercase tracking-wide">Coach</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Per allenarti su misura il Coach deve leggere i tuoi dati. Prima di iniziare ti diciamo come.
        </p>
      </div>
      <ul className="space-y-3 rounded-3xl bg-card p-5 ring-1 ring-border/60">
        {POINTS.map(({ icon: Icon, title, text }) => (
          <li key={title} className="flex gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-muted">
              <Icon className="h-4 w-4" aria-hidden />
            </span>
            <span>
              <span className="block text-sm font-semibold">{title}</span>
              <span className="block text-sm text-muted-foreground">{text}</span>
            </span>
          </li>
        ))}
      </ul>
      <p className="text-xs text-muted-foreground">
        Il Coach dà indicazioni generali di allenamento: non è un medico. Dettagli nell&apos;
        <Link href={PRIVACY_PATH} className="underline">
          informativa privacy
        </Link>
        .
      </p>
      <button
        type="button"
        onClick={accept}
        disabled={saving}
        className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-foreground text-sm font-semibold text-background disabled:opacity-50"
      >
        {saving ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <ShieldCheck className="h-4 w-4" aria-hidden />}
        Acconsento e attivo il Coach
      </button>
      <Link href="/dashboard" className="block text-center text-sm text-muted-foreground">
        Non ora
      </Link>
    </div>
  );
}
