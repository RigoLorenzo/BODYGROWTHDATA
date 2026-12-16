/** Come si installa l'app sul dispositivo in uso */
export type InstallPlatform =
  | "installed" // già aperta dalla schermata Home
  | "ios-safari" // Condividi → Aggiungi alla schermata Home
  | "ios-browser" // Chrome, Firefox, Edge su iPhone: stessa voce, nel menu Condividi del browser
  | "in-app" // browser interno di Instagram, WhatsApp, LinkedIn…: non può installare
  | "prompt"; // Android e desktop: il browser offre l'installazione diretta

const IN_APP = /FBAN|FBAV|FB_IAB|Instagram|LinkedInApp|WhatsApp|Line\/|Snapchat|TikTok|Twitter|GSA\//i;
const IOS = /iPhone|iPad|iPod/i;
const IOS_OTHER_BROWSER = /CriOS|FxiOS|EdgiOS|OPiOS/i;

export function installPlatform(userAgent: string, standalone: boolean, touchMac = false): InstallPlatform {
  if (standalone) return "installed";
  if (IN_APP.test(userAgent)) return "in-app";
  // iPadOS si presenta come Mac: lo riconosce il touch
  const ios = IOS.test(userAgent) || touchMac;
  if (!ios) return "prompt";
  return IOS_OTHER_BROWSER.test(userAgent) ? "ios-browser" : "ios-safari";
}

export const INSTALL_SNOOZE_KEY = "bg-install-snoozed-until";
export const INSTALL_SNOOZE_MS = 3 * 24 * 60 * 60 * 1000;

/** L'invito è stato rimandato e il rinvio non è ancora scaduto */
export function isSnoozed(storedUntil: string | null, now = Date.now()): boolean {
  const until = Number(storedUntil);
  return Number.isFinite(until) && until > now;
}
