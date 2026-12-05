"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { signOut } from "next-auth/react";
import { Check, HeartPulse, Loader2, ShieldCheck } from "lucide-react";
import { toast } from "@/hooks/use-toast";
import { PRIVACY_PATH } from "@/lib/legal";
import { DeleteAccount } from "./delete-account";
import { cn } from "@/lib/utils";

function ConsentCheck({
  checked,
  onChange,
  icon: Icon,
  title,
  children,
}: {
  checked: boolean;
  onChange: (value: boolean) => void;
  icon: typeof ShieldCheck;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <label className={cn("flex cursor-pointer gap-3 rounded-2xl p-4 ring-1 transition-colors", checked ? "bg-brand/10 ring-brand" : "bg-card ring-border/60")}>
      <input type="checkbox" className="sr-only" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span
        aria-hidden
        className={cn(
          "mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md ring-1",
          checked ? "bg-brand text-zinc-950 ring-brand" : "ring-border"
        )}
      >
        {checked && <Check className="h-4 w-4" />}
      </span>
      <span className="min-w-0">
        <span className="flex items-center gap-1.5 text-sm font-semibold">
          <Icon className="h-4 w-4" aria-hidden /> {title}
        </span>
        <span className="mt-1 block text-sm text-muted-foreground">{children}</span>
      </span>
    </label>
  );
}

/**
 * Primo accesso (o informativa aggiornata): informativa e consenso esplicito
 * ai dati sulla salute, due spunte separate e obbligatorie.
 */
export function ConsentForm({ next }: { next: string }) {
  const router = useRouter();
  const [privacy, setPrivacy] = useState(false);
  const [health, setHealth] = useState(false);
  const [saving, setSaving] = useState(false);
  const [declined, setDeclined] = useState(false);

  const accept = async () => {
    setSaving(true);
    const res = await fetch("/api/user/consent", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ scope: "privacy", privacy: true, health: true }),
    }).catch(() => null);
    if (!res?.ok) {
      setSaving(false);
      toast({ title: "Non riuscito", description: "Controlla la connessione e riprova.", variant: "destructive" });
      return;
    }
    router.replace(next);
    router.refresh();
  };

  if (declined) {
    return (
      <div className="space-y-4">
        <p className="text-sm text-muted-foreground">
          Senza questi consensi non possiamo salvare allenamenti e dati sulla salute, quindi l&apos;app non può funzionare.
          Puoi uscire e tornare quando vuoi, oppure eliminare il tuo account e tutti i dati.
        </p>
        <button type="button" onClick={() => setDeclined(false)} className="h-12 w-full rounded-2xl bg-foreground text-sm font-semibold text-background">
          Torna indietro
        </button>
        <button type="button" onClick={() => signOut({ callbackUrl: "/login" })} className="h-12 w-full rounded-2xl bg-muted text-sm font-semibold">
          Esci
        </button>
        <DeleteAccount />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <ConsentCheck checked={privacy} onChange={setPrivacy} icon={ShieldCheck} title="Informativa privacy">
        Ho letto l&apos;
        <Link href={PRIVACY_PATH} target="_blank" className="font-medium text-foreground underline">
          informativa privacy
        </Link>
        : so quali dati usa l&apos;app, con chi li condivide e come cancellarli.
      </ConsentCheck>
      <ConsentCheck checked={health} onChange={setHealth} icon={HeartPulse} title="Dati sulla salute">
        Acconsento al trattamento dei miei dati sulla salute (battito, sonno, attività, misure corporee) per far funzionare
        l&apos;app. Posso revocarlo eliminando i dati o l&apos;account.
      </ConsentCheck>
      <button
        type="button"
        onClick={accept}
        disabled={!privacy || !health || saving}
        className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-foreground text-sm font-semibold text-background disabled:opacity-40"
      >
        {saving && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />} Accetto e continuo
      </button>
      <button type="button" onClick={() => setDeclined(true)} className="h-11 w-full text-sm text-muted-foreground">
        Non accetto
      </button>
    </div>
  );
}
