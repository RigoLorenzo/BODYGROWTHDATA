/** Iscrizione del browser alle notifiche push (solo lato client) */

export type PushSupport = "supported" | "ios-needs-install" | "unsupported";

export function pushSupport(): PushSupport {
  if (typeof window === "undefined") return "unsupported";
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent);
  const standalone =
    window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
  // Su iPhone le push arrivano solo all'app aggiunta alla schermata Home (iOS 16.4+)
  if (ios && !standalone) return "ios-needs-install";
  return "serviceWorker" in navigator && "PushManager" in window && "Notification" in window ? "supported" : "unsupported";
}

function keyBytes(base64: string): Uint8Array<ArrayBuffer> {
  const padded = (base64 + "=".repeat((4 - (base64.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(padded);
  const bytes = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
  return bytes;
}

export async function currentSubscription(): Promise<PushSubscription | null> {
  const registration = await navigator.serviceWorker.getRegistration();
  return registration ? registration.pushManager.getSubscription() : null;
}

async function send(method: "POST" | "DELETE", body: unknown) {
  const res = await fetch("/api/notifications/subscription", {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error((await res.json().catch(() => null))?.error ?? "Operazione non riuscita");
}

/** Spente a mano su questo dispositivo: non si riattivano da sole */
const OFF_KEY = "bg:push-off";
export const isPushTurnedOff = () => localStorage.getItem(OFF_KEY) === "1";

/** Notifiche pubbliche dal server, o null se non configurate */
export async function pushPublicKey(): Promise<string | null> {
  const res = await fetch("/api/notifications/settings");
  if (!res.ok) return null;
  const body = (await res.json()) as { configured?: boolean; publicKey?: string | null };
  return body.configured && body.publicKey ? body.publicKey : null;
}

/**
 * Da chiedere all'utente: supportate, mai decise sul dispositivo e non spente a mano.
 * Con il permesso già dato basta iscriversi in silenzio (subscribeIfGranted).
 */
export function shouldAskPush(): boolean {
  return pushSupport() === "supported" && Notification.permission === "default" && !isPushTurnedOff();
}

/** Chiede il permesso, iscrive il browser e lo registra sul server */
export async function enablePush(publicKey: string): Promise<void> {
  const permission = await Notification.requestPermission();
  if (permission !== "granted") throw new Error("Permesso negato: puoi riattivarlo dalle impostazioni del browser o del telefono.");
  localStorage.removeItem(OFF_KEY);
  const registration = (await navigator.serviceWorker.getRegistration()) ?? (await navigator.serviceWorker.register("/sw.js"));
  await navigator.serviceWorker.ready;
  const subscription =
    (await registration.pushManager.getSubscription()) ??
    (await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(publicKey) }));
  await send("POST", subscription.toJSON());
}

/**
 * Permesso già concesso ma browser non iscritto (nuovo dispositivo, app
 * reinstallata): si iscrive senza chiedere nulla. Mai se spente a mano.
 */
export async function subscribeIfGranted(): Promise<void> {
  if (pushSupport() !== "supported" || Notification.permission !== "granted" || isPushTurnedOff()) return;
  const existing = await currentSubscription();
  // Già iscritto: si ri-registra (upsert) nel caso il salvataggio sul server fosse fallito
  if (existing) return send("POST", existing.toJSON());
  const key = await pushPublicKey();
  if (key) await enablePush(key);
}

/** Invito alle notifiche rifiutato ("Non ora"): torna dopo tre settimane */
const INVITE_KEY = "bg:push-invite-dismissed";
const INVITE_SNOOZE_MS = 21 * 24 * 60 * 60 * 1000;

export const snoozePushInvite = () => localStorage.setItem(INVITE_KEY, String(Date.now()));

export function isPushInviteSnoozed(): boolean {
  const at = Number(localStorage.getItem(INVITE_KEY));
  return Number.isFinite(at) && at > 0 && Date.now() - at < INVITE_SNOOZE_MS;
}

export async function disablePush(): Promise<void> {
  localStorage.setItem(OFF_KEY, "1");
  const subscription = await currentSubscription();
  if (!subscription) return;
  await send("DELETE", { endpoint: subscription.endpoint }).catch(() => undefined);
  await subscription.unsubscribe();
}
