"use client";

import { useState } from "react";
import { BellRing, X } from "lucide-react";
import { toast } from "@/hooks/use-toast";
import { enablePush, pushPublicKey } from "@/components/notifications/push-client";

/** Una sola richiesta per volta: tre settimane prima di riproporla */
export const PUSH_INVITE_KEY = "bg:push-invite-dismissed";
const SNOOZE_MS = 21 * 24 * 60 * 60 * 1000;

export const isPushInviteSnoozed = () => {
  const at = Number(localStorage.getItem(PUSH_INVITE_KEY));
  return Number.isFinite(at) && at > 0 && Date.now() - at < SNOOZE_MS;
};

/** Notifiche mai attivate su questo dispositivo: un tocco per attivarle */
export function PushInvite({ onDone }: { onDone: () => void }) {
  const [busy, setBusy] = useState(false);

  const dismiss = () => {
    localStorage.setItem(PUSH_INVITE_KEY, String(Date.now()));
    onDone();
  };

  const activate = async () => {
    setBusy(true);
    try {
      const key = await pushPublicKey();
      if (!key) throw new Error("Le notifiche non sono ancora disponibili.");
      await enablePush(key);
      toast({ title: "Notifiche attive", description: "Le gestisci da Profilo → Impostazioni → Notifiche." });
      onDone();
    } catch (e) {
      toast({ title: "Notifiche non attivate", description: (e as Error).message });
      dismiss();
    }
  };

  return (
    <section className="relative rounded-3xl bg-card p-4 pr-12 ring-1 ring-border/60" aria-label="Attiva le notifiche">
      <button type="button" onClick={activate} disabled={busy} className="flex w-full items-center gap-3 text-left disabled:opacity-60">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-muted">
          <BellRing className={busy ? "h-5 w-5 animate-pulse" : "h-5 w-5"} aria-hidden />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-semibold leading-tight">Attiva le notifiche</span>
          <span className="mt-0.5 block text-sm text-muted-foreground">
            Serie in pericolo, riepilogo del lunedì, corse e Coach. Al massimo tre al giorno.
          </span>
        </span>
      </button>
      <button
        type="button"
        onClick={dismiss}
        aria-label="Non ora"
        className="absolute right-2 top-2 flex h-9 w-9 items-center justify-center rounded-full text-muted-foreground active:bg-muted"
      >
        <X className="h-4 w-4" aria-hidden />
      </button>
    </section>
  );
}
