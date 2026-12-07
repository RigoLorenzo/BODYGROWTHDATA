"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { toast } from "@/hooks/use-toast";
import { unanswered } from "@/lib/plan-import/review";
import type { ImportAnswers, PlanImportView } from "@/lib/plan-import/types";
import { PrimaryAction } from "@/components/ui/primary-action";
import { AI_CONSENT_REQUIRED } from "@/lib/legal";
import { AiConsentPrompt } from "@/components/legal/ai-consent-prompt";
import { UploadStep } from "./upload-step";
import { ImportQuestion } from "./import-question";
import { DraftPreview } from "./draft-preview";

const READING_STEPS = ["Leggo il file…", "Riconosco gli esercizi…", "Controllo serie, ripetizioni e recuperi…", "Divido i giorni…"];
/** L'id dell'importazione resta nell'indirizzo: ricaricando la pagina si riprende da qui */
const PARAM = "import";

class RequestError extends Error {
  constructor(
    message: string,
    readonly code?: string
  ) {
    super(message);
  }
}

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init);
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new RequestError(body?.error ?? "Errore di rete. Riprova.", body?.code);
  return body as T;
}

function Reading() {
  const [step, setStep] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => setStep((s) => Math.min(s + 1, READING_STEPS.length - 1)), 9000);
    return () => clearInterval(timer);
  }, []);
  return (
    <div role="status" className="flex flex-col items-center gap-4 rounded-3xl bg-muted/50 px-6 py-12 text-center">
      <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" aria-hidden />
      <p className="font-semibold">{READING_STEPS[step]}</p>
      <p className="text-sm text-muted-foreground">Può volerci fino a un minuto. Non chiudere la pagina.</p>
    </div>
  );
}

/**
 * Importazione di un piano: file → lettura dell'AI → domande su ciò che
 * manca → piano creato e attivato. Usata nel benvenuto e nella sezione Piano.
 */
export function PlanImportFlow({ next, onSkip }: { next: string; onSkip?: { href: string; label: string } }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();
  const importId = searchParams.get(PARAM);

  const [view, setView] = useState<PlanImportView | null>(null);
  const [answers, setAnswers] = useState<ImportAnswers>({});
  const [busy, setBusy] = useState<"reading" | "applying" | null>(importId ? "reading" : null);
  const [error, setError] = useState<string | null>(null);
  /** Passo da ripetere dopo il consenso all'invio dei dati all'AI */
  const [awaitingConsent, setAwaitingConsent] = useState<(() => Promise<PlanImportView>) | null>(null);

  const remember = (id: string | null) => {
    const params = new URLSearchParams(searchParams.toString());
    if (id) params.set(PARAM, id);
    else params.delete(PARAM);
    const query = params.toString();
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
  };

  useEffect(() => {
    if (!importId || view?.id === importId) return;
    request<PlanImportView>(`/api/plan-import/${encodeURIComponent(importId)}`)
      .then((v) => {
        setView(v);
        setAnswers(v.answers);
      })
      .catch(() => remember(null))
      .finally(() => setBusy(null));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [importId]);

  const run = async (step: () => Promise<PlanImportView>) => {
    setBusy("reading");
    setError(null);
    try {
      const v = await step();
      setView(v);
      setAnswers({});
      remember(v.id);
    } catch (e) {
      if (e instanceof RequestError && e.code === AI_CONSENT_REQUIRED) setAwaitingConsent(() => step);
      else setError(e instanceof Error ? e.message : "Errore. Riprova.");
    } finally {
      setBusy(null);
    }
  };

  const upload = (files: File[]) => {
    const form = new FormData();
    files.forEach((f) => form.append("files", f));
    return run(() => request<PlanImportView>("/api/plan-import", { method: "POST", body: form }));
  };

  const resplit = (days: string) =>
    run(() =>
      request<PlanImportView>(`/api/plan-import/${view!.id}/split`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ days: Number(days) }),
      })
    );

  const apply = async () => {
    if (!view) return;
    setBusy("applying");
    setError(null);
    try {
      await request(`/api/plan-import/${view.id}/apply`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ answers }),
      });
      await queryClient.invalidateQueries({ queryKey: ["programs"] });
      toast({ title: "Piano attivato", description: "Lo trovi in Piano e in Home." });
      router.replace(next);
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Errore. Riprova.");
      setBusy(null);
    }
  };

  const restart = () => {
    setView(null);
    setAnswers({});
    setError(null);
    remember(null);
  };

  if (busy === "reading") return <Reading />;

  if (awaitingConsent) {
    return (
      <AiConsentPrompt
        onAccepted={() => {
          const step = awaitingConsent;
          setAwaitingConsent(null);
          void run(step);
        }}
        onCancel={() => setAwaitingConsent(null)}
      />
    );
  }

  if (!view) {
    return (
      <>
        <UploadStep onSubmit={upload} error={error} />
        {onSkip && (
          <Link
            href={onSkip.href}
            className="mt-2 flex min-h-12 w-full items-center justify-center rounded-2xl text-sm font-semibold text-muted-foreground active:bg-muted"
          >
            {onSkip.label}
          </Link>
        )}
      </>
    );
  }

  if (view.status === "invalid") {
    return (
      <div className="space-y-4">
        <div className="rounded-3xl bg-muted/60 p-6">
          <p className="font-semibold">Non ho trovato un piano di allenamento</p>
          <p className="mt-1 text-sm text-muted-foreground">{view.invalidReason}</p>
        </div>
        <PrimaryAction onClick={restart}>Carica un altro file</PrimaryAction>
      </div>
    );
  }

  if (view.status === "applied") {
    return (
      <div className="space-y-4">
        <p className="rounded-3xl bg-muted/60 p-6 font-semibold">Questo piano è già stato creato.</p>
        <PrimaryAction onClick={() => router.replace(next)}>Continua</PrimaryAction>
      </div>
    );
  }

  const split = view.questions.find((q) => q.kind === "split");
  if (split) {
    return (
      <div className="space-y-4">
        <ImportQuestion question={split} value={answers.split} onChange={(v) => setAnswers({ split: v })} />
        {error && <p role="alert" className="text-sm text-destructive-strong">{error}</p>}
        {!view.canResplit && (
          <p className="text-sm text-muted-foreground">Non riesco a dividere questo piano: crealo a mano o carica un file diverso.</p>
        )}
        <PrimaryAction onClick={() => resplit(answers.split!)} disabled={!answers.split || !view.canResplit}>
          Dividi il piano
        </PrimaryAction>
        <button type="button" onClick={restart} className="flex min-h-12 w-full items-center justify-center text-sm font-semibold text-muted-foreground">
          Carica un altro file
        </button>
      </div>
    );
  }

  const open = unanswered(view.questions, answers);
  return (
    <div className="space-y-6">
      {view.draft && (
        <div>
          <h2 className="font-display text-2xl font-bold uppercase">{view.draft.planName}</h2>
          <p className="text-sm text-muted-foreground">Letto da {view.fileNames.join(", ")}</p>
        </div>
      )}

      {view.questions.length > 0 && (
        <section className="space-y-3" aria-label="Domande">
          <p className="text-sm text-muted-foreground">
            Mi mancano alcune informazioni: rispondi per creare il piano esattamente come il tuo ({view.questions.length}{" "}
            {view.questions.length === 1 ? "domanda" : "domande"}).
          </p>
          {view.questions.map((q) => (
            <ImportQuestion key={q.id} question={q} value={answers[q.id]} onChange={(v) => setAnswers((a) => ({ ...a, [q.id]: v }))} />
          ))}
        </section>
      )}

      {view.draft && <DraftPreview draft={view.draft} answers={answers} />}

      {error && <p role="alert" className="rounded-2xl bg-destructive/10 px-4 py-3 text-sm text-destructive-strong">{error}</p>}
      <div className="space-y-2">
        <PrimaryAction onClick={apply} disabled={open.length > 0} loading={busy === "applying"}>
          {open.length > 0 ? `Mancano ${open.length} ${open.length === 1 ? "risposta" : "risposte"}` : "Crea e attiva il piano"}
        </PrimaryAction>
        <button type="button" onClick={restart} className="flex min-h-12 w-full items-center justify-center text-sm font-semibold text-muted-foreground">
          Ricomincia con un altro file
        </button>
      </div>
    </div>
  );
}
