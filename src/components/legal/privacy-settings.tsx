"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Copy, Download, FileText, Loader2, Sparkles } from "lucide-react";
import { toast } from "@/hooks/use-toast";
import { PRIVACY_PATH } from "@/lib/legal";
import { DeleteAccount } from "./delete-account";

interface Props {
  userId: string;
  email: string | null;
  privacyAcceptedAt: string | null;
  coachConsentAt: string | null;
}

const fmt = (iso: string) => new Date(iso).toLocaleDateString("it-IT", { day: "numeric", month: "long", year: "numeric" });

function Card({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-3 rounded-3xl bg-card p-5 ring-1 ring-border/60">
      <h2 className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">{title}</h2>
      {children}
    </section>
  );
}

/** Privacy e dati: ID account, consensi, download ed eliminazione */
export function PrivacySettings({ userId, email, privacyAcceptedAt, coachConsentAt }: Props) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  const copyId = async () => {
    await navigator.clipboard.writeText(userId).catch(() => null);
    toast({ title: "ID copiato", description: userId });
  };

  const setCoach = async (granted: boolean) => {
    setBusy(true);
    const res = await fetch("/api/user/consent", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ scope: "coach", granted }),
    }).catch(() => null);
    setBusy(false);
    if (!res?.ok) {
      toast({ title: "Non riuscito", description: "Riprova tra poco.", variant: "destructive" });
      return;
    }
    toast({ title: granted ? "Coach attivato" : "Consenso revocato", description: granted ? undefined : "L'AI non riceverà più i tuoi dati." });
    router.refresh();
  };

  return (
    <div className="space-y-4">
      <Card title="Il tuo account">
        <div>
          <p className="text-xs text-muted-foreground">ID account{email ? ` · ${email}` : ""}</p>
          <div className="mt-1 flex items-center gap-2">
            <code className="min-w-0 flex-1 truncate rounded-xl bg-muted px-3 py-2 text-sm">{userId}</code>
            <button type="button" onClick={copyId} aria-label="Copia l'ID" className="flex h-10 w-10 items-center justify-center rounded-full active:bg-muted">
              <Copy className="h-4 w-4" />
            </button>
          </div>
          <p className="mt-1 text-xs text-muted-foreground">Serve all&apos;assistenza per riconoscere il tuo account.</p>
        </div>
      </Card>

      <Card title="Consensi">
        <div className="flex items-start gap-3">
          <FileText className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
          <p className="flex-1 text-sm">
            Informativa e dati sulla salute: {privacyAcceptedAt ? `accettati il ${fmt(privacyAcceptedAt)}` : "da accettare"}.{" "}
            <Link href={PRIVACY_PATH} className="underline">
              Leggi l&apos;informativa
            </Link>
          </p>
        </div>
        <div className="flex items-start gap-3">
          <Sparkles className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
          <div className="flex-1 text-sm">
            <p>
              Invio dei dati all&apos;AI (Coach e lettura dei piani, Anthropic):{" "}
              {coachConsentAt ? `attivo dal ${fmt(coachConsentAt)}` : "non attivo"}.
            </p>
            <button
              type="button"
              disabled={busy}
              onClick={() => setCoach(!coachConsentAt)}
              className="mt-2 flex h-10 items-center gap-2 rounded-full bg-muted px-4 text-sm font-medium disabled:opacity-50"
            >
              {busy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
              {coachConsentAt ? "Revoca il consenso" : "Dai il consenso"}
            </button>
          </div>
        </div>
      </Card>

      <Card title="I tuoi dati">
        <a href="/api/user/export" className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-muted text-sm font-semibold">
          <Download className="h-4 w-4" aria-hidden /> Scarica tutti i tuoi dati (JSON)
        </a>
        <DeleteAccount />
      </Card>
    </div>
  );
}
