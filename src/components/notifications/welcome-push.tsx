"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Bell, CalendarClock, Flame, Loader2 } from "lucide-react";
import { toast } from "@/hooks/use-toast";
import { PrimaryAction } from "@/components/ui/primary-action";
import { IosHint } from "./notification-settings";
import { enablePush, pushPublicKey, pushSupport, shouldAskPush, snoozePushInvite, subscribeIfGranted } from "./push-client";
import { StepIndicator } from "@/components/onboarding/step-indicator";
import type { StepPosition } from "@/lib/onboarding-steps";

type Step = "checking" | "ask" | "ios";

const BENEFITS = [
  { icon: Flame, text: "Un avviso se la serie di settimane è in pericolo" },
  { icon: CalendarClock, text: "Il riepilogo della settimana, il lunedì mattina" },
  { icon: Bell, text: "Corse sincronizzate e risposte del Coach" },
];

/**
 * Benvenuto, ultimo passo: notifiche attive di base. Il browser richiede un
 * tocco per il permesso, quindi un pulsante solo; si spengono dalle Impostazioni.
 * Dove non servono (permesso già dato o negato, non supportate) si va avanti da soli.
 */
export function WelcomePush({ next, position }: { next: string; position: StepPosition }) {
  const router = useRouter();
  const [step, setStep] = useState<Step>("checking");
  const [publicKey, setPublicKey] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const done = () => {
    router.replace(next);
    router.refresh();
  };

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const key = await pushPublicKey().catch(() => null);
      if (cancelled) return;
      if (!key) return done();
      if (pushSupport() === "ios-needs-install") return setStep("ios");
      if (!shouldAskPush()) {
        await subscribeIfGranted().catch(() => undefined);
        return done();
      }
      setPublicKey(key);
      setStep("ask");
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const activate = async () => {
    if (!publicKey) return done();
    setBusy(true);
    try {
      await enablePush(publicKey);
      toast({ title: "Notifiche attive", description: "Le gestisci da Profilo → Impostazioni → Notifiche." });
    } catch (e) {
      snoozePushInvite();
      toast({ title: "Notifiche non attivate", description: (e as Error).message });
    }
    done();
  };

  /** "Non ora": la Home non ripropone subito lo stesso invito */
  const skip = () => {
    snoozePushInvite();
    done();
  };

  if (step === "checking") {
    return <Loader2 className="mx-auto mt-24 h-6 w-6 animate-spin text-muted-foreground" aria-label="Caricamento" />;
  }

  return (
    <div className="container mx-auto max-w-xl px-4 pb-10 pt-8">
      <StepIndicator {...position} />
      <h1 className="mt-1 font-display text-4xl font-extrabold uppercase leading-none">Ti avvisiamo noi</h1>
      <p className="mt-3 text-sm text-muted-foreground">
        Poche notifiche, solo quando servono: al massimo tre al giorno. Puoi spegnerle tutte o una per una dalle Impostazioni.
      </p>
      <ul className="mt-6 space-y-3">
        {BENEFITS.map(({ icon: Icon, text }) => (
          <li key={text} className="flex items-center gap-3 text-sm">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-muted">
              <Icon className="h-4 w-4" aria-hidden />
            </span>
            {text}
          </li>
        ))}
      </ul>
      <div className="mt-8 space-y-2">
        {step === "ios" ? (
          <>
            <IosHint />
            <PrimaryAction onClick={done} className="mt-4">
              Continua
            </PrimaryAction>
          </>
        ) : (
          <>
            <PrimaryAction onClick={activate} loading={busy}>
              Attiva le notifiche
            </PrimaryAction>
            <button
              type="button"
              onClick={skip}
              disabled={busy}
              className="flex min-h-12 w-full items-center justify-center rounded-2xl text-sm font-semibold text-muted-foreground active:bg-muted"
            >
              Non ora
            </button>
          </>
        )}
      </div>
    </div>
  );
}
