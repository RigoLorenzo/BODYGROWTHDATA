"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ChevronRight, Watch, X } from "lucide-react";

const STORAGE_KEY = "bg:watch-invite-dismissed";
/** Chiuso l'invito, torna dopo tre settimane: abbastanza per non disturbare */
const SNOOZE_MS = 21 * 24 * 60 * 60 * 1000;

const isSnoozed = () => {
  const at = Number(localStorage.getItem(STORAGE_KEY));
  return Number.isFinite(at) && at > 0 && Date.now() - at < SNOOZE_MS;
};

/** In cima alla Home finché non c'è un orologio o Strava collegato */
export function WatchInvite() {
  // Visibile solo dopo aver letto la scelta salvata: niente lampeggio per chi l'ha chiuso
  const [visible, setVisible] = useState(false);
  useEffect(() => setVisible(!isSnoozed()), []);

  if (!visible) return null;

  const dismiss = () => {
    localStorage.setItem(STORAGE_KEY, String(Date.now()));
    setVisible(false);
  };

  return (
    <section className="relative rounded-3xl bg-card p-4 pr-12 ring-1 ring-border/60" aria-label="Collega il tuo orologio">
      <Link href="/profile/settings/dispositivi" className="flex items-center gap-3">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-muted">
          <Watch className="h-5 w-5" aria-hidden />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-semibold leading-tight">Collega il tuo orologio</span>
          <span className="mt-0.5 block text-sm text-muted-foreground">
            Garmin, Mi Fitness o Strava: corse automatiche, sonno, battito e recupero.
          </span>
        </span>
        <ChevronRight className="h-5 w-5 shrink-0 text-muted-foreground" aria-hidden />
      </Link>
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
