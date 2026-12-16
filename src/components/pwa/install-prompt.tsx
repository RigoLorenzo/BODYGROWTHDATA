"use client";

import { useCallback, useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { MoreHorizontal, PlusSquare, Share, X } from "lucide-react";
import { AppLogo } from "@/components/brand/app-logo";
import { isFocusPath } from "@/components/layout/dashboard-shell";
import {
  INSTALL_SNOOZE_KEY,
  INSTALL_SNOOZE_MS,
  installPlatform,
  isSnoozed,
  type InstallPlatform,
} from "@/lib/pwa/install";

/** Evento non standard di Chromium: permette di aprire l'installazione da un pulsante */
type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

const SHOW_DELAY_MS = 1200;

function detectPlatform(): InstallPlatform {
  const standalone =
    window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true;
  const touchMac = navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1;
  return installPlatform(navigator.userAgent, standalone, touchMac);
}

function readSnoozed(): boolean {
  try {
    return isSnoozed(localStorage.getItem(INSTALL_SNOOZE_KEY));
  } catch {
    return false;
  }
}

function snooze() {
  try {
    localStorage.setItem(INSTALL_SNOOZE_KEY, String(Date.now() + INSTALL_SNOOZE_MS));
  } catch {
    // Navigazione privata: l'invito tornerà alla prossima visita
  }
}

/**
 * Invito ad aggiungere BodyGrowth alla schermata Home, alla prima visita dal
 * browser. Android e desktop installano con un tocco; su iPhone il browser
 * non lo permette, quindi mostriamo i passaggi. "Più tardi" lo rimanda di 3 giorni.
 */
export function InstallPrompt() {
  const pathname = usePathname();
  const [platform, setPlatform] = useState<InstallPlatform | null>(null);
  const [deferred, setDeferred] = useState<BeforeInstallPromptEvent | null>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const detected = detectPlatform();
    setPlatform(detected);
    if (detected === "installed" || readSnoozed()) return;

    const onBeforeInstall = (event: Event) => {
      event.preventDefault();
      setDeferred(event as BeforeInstallPromptEvent);
      setOpen(true);
    };
    const onInstalled = () => setOpen(false);
    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    window.addEventListener("appinstalled", onInstalled);

    // Su iPhone non arriva nessun evento: l'invito parte da solo
    const timer = detected === "prompt" ? undefined : setTimeout(() => setOpen(true), SHOW_DELAY_MS);

    return () => {
      window.removeEventListener("beforeinstallprompt", onBeforeInstall);
      window.removeEventListener("appinstalled", onInstalled);
      clearTimeout(timer);
    };
  }, []);

  const dismiss = useCallback(() => {
    snooze();
    setOpen(false);
  }, []);

  const install = useCallback(async () => {
    if (!deferred) return;
    await deferred.prompt();
    const { outcome } = await deferred.userChoice;
    setDeferred(null);
    if (outcome === "dismissed") snooze();
    setOpen(false);
  }, [deferred]);

  if (!open || !platform || isFocusPath(pathname ?? "")) return null;

  return (
    <div className="fixed inset-0 z-[95] flex items-end justify-center bg-black/50 p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] animate-fade-in sm:items-center">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="install-title"
        className="relative w-full max-w-sm rounded-3xl border bg-card p-5 text-card-foreground shadow-2xl"
      >
        <button
          type="button"
          onClick={dismiss}
          aria-label="Chiudi"
          className="absolute right-3 top-3 inline-flex h-9 w-9 items-center justify-center rounded-full text-muted-foreground hover:bg-muted"
        >
          <X className="h-5 w-5" />
        </button>

        <div className="flex items-center gap-3 pr-8">
          <AppLogo size={56} />
          <div>
            <h2 id="install-title" className="text-lg font-bold leading-tight">
              Installa BodyGrowth
            </h2>
            <p className="text-sm text-muted-foreground">A schermo intero, dalla schermata Home</p>
          </div>
        </div>

        <InstallBody platform={platform} canPrompt={!!deferred} />

        <div className="mt-5 flex gap-2">
          <button
            type="button"
            onClick={dismiss}
            className="h-11 flex-1 rounded-xl border text-sm font-semibold touch-manipulation"
          >
            Più tardi
          </button>
          {deferred && (
            <button
              type="button"
              onClick={install}
              className="h-11 flex-1 rounded-xl bg-primary text-sm font-semibold text-primary-foreground touch-manipulation"
            >
              Installa
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

function InstallBody({ platform, canPrompt }: { platform: InstallPlatform; canPrompt: boolean }) {
  if (platform === "prompt") {
    return canPrompt ? (
      <p className="mt-4 text-sm text-muted-foreground">
        Si apre come un&apos;app, con le notifiche e senza la barra del browser.
      </p>
    ) : null;
  }

  if (platform === "in-app") {
    return (
      <Steps
        steps={[
          <>
            Tocca <MoreHorizontal className="inline h-4 w-4 align-[-3px]" /> e scegli <b>Apri nel browser</b> (Safari)
          </>,
          <>
            Poi tocca <Share className="inline h-4 w-4 align-[-3px]" /> <b>Condividi</b> e{" "}
            <b>Aggiungi alla schermata Home</b>
          </>,
        ]}
      />
    );
  }

  const where = platform === "ios-safari" ? "in basso (o in ⋯)" : "nella barra dell'indirizzo (o in ⋯)";
  return (
    <Steps
      steps={[
        <>
          Tocca <Share className="inline h-4 w-4 align-[-3px]" /> <b>Condividi</b> {where}
        </>,
        <>
          Scegli <PlusSquare className="inline h-4 w-4 align-[-3px]" /> <b>Aggiungi alla schermata Home</b>
        </>,
        <>
          Conferma con <b>Aggiungi</b>
        </>,
      ]}
    />
  );
}

function Steps({ steps }: { steps: React.ReactNode[] }) {
  return (
    <ol className="mt-4 space-y-2.5">
      {steps.map((step, index) => (
        <li key={index} className="flex items-start gap-3 text-sm">
          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-bold">
            {index + 1}
          </span>
          <span className="pt-0.5">{step}</span>
        </li>
      ))}
    </ol>
  );
}
