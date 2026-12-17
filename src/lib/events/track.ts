import type { ClientEvent, EventProps } from "./names";

/**
 * Invia un evento dal browser. sendBeacon sopravvive alla navigazione
 * (es. "Riduci" che porta alla Home); errori ignorati: è solo misura.
 */
export function track(name: ClientEvent, props?: EventProps): void {
  if (typeof window === "undefined") return;
  const body = JSON.stringify({ name, props });
  try {
    const blob = new Blob([body], { type: "application/json" });
    if (navigator.sendBeacon?.("/api/events", blob)) return;
  } catch {
    // si prova con fetch
  }
  fetch("/api/events", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body,
    keepalive: true,
  }).catch(() => {});
}

const OPENED_KEY = "bg:app-opened";

/** Giorno locale AAAA-MM-GG: una apertura al giorno per dispositivo */
export function localDay(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** Vero se oggi questo dispositivo non ha ancora registrato l'apertura */
export function shouldTrackOpen(lastDay: string | null, today: string): boolean {
  return lastDay !== today;
}

export function trackAppOpened(): void {
  try {
    const today = localDay(new Date());
    if (!shouldTrackOpen(localStorage.getItem(OPENED_KEY), today)) return;
    localStorage.setItem(OPENED_KEY, today);
  } catch {
    // senza localStorage (navigazione privata) si registra comunque
  }
  const standalone =
    window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true;
  track("app_opened", { standalone, path: window.location.pathname.slice(0, 60) });
}
