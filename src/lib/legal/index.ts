/**
 * Privacy: versione dell'informativa, percorsi e dati del titolare.
 * Cambiando PRIVACY_VERSION l'informativa si richiede a tutti al prossimo accesso.
 */
export const PRIVACY_VERSION = "2026-12-05";
export const PRIVACY_UPDATED_LABEL = "5 dicembre 2026";
export const PRIVACY_PATH = "/privacy";
export const CONSENT_PATH = "/consenso";
export const PRIVACY_SETTINGS_PATH = "/profile/settings/privacy";

/** Parola da scrivere per eliminare l'account: un tocco per sbaglio non cancella nulla */
export const DELETE_CONFIRMATION = "ELIMINA";

export interface Controller {
  name: string | null;
  email: string | null;
}

/** Titolare del trattamento, da variabili su Vercel (dati pubblici dell'informativa) */
export function privacyController(): Controller {
  return {
    name: process.env.PRIVACY_CONTROLLER_NAME?.trim() || null,
    email: process.env.PRIVACY_CONTACT_EMAIL?.trim() || null,
  };
}

/** L'informativa va (ri)chiesta: mai accettata o accettata in una versione precedente */
export function needsPrivacyConsent(user: { privacyAcceptedAt: Date | null; privacyVersion: string | null }): boolean {
  return !user.privacyAcceptedAt || user.privacyVersion !== PRIVACY_VERSION;
}

/** Filtro Prisma sugli utenti che hanno accettato l'informativa in vigore (lavori in background) */
export const CONSENTED_USER = { privacyAcceptedAt: { not: null }, privacyVersion: PRIVACY_VERSION } as const;

/** Codice d'errore delle API che inviano dati all'AI senza il consenso dell'utente */
export const AI_CONSENT_REQUIRED = "AI_CONSENT_REQUIRED";
