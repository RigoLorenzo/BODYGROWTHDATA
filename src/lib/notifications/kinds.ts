/**
 * Tipi di notifica push, con spiegazione per le impostazioni e valore di
 * default. Modulo puro, usato anche nel browser.
 *
 * Poche notifiche e utili: al massimo una programmata al giorno (il cron
 * sceglie la più importante) e un tetto giornaliero complessivo.
 */

export const NOTIFICATION_KINDS = [
  "recovery",
  "streak_at_risk",
  "goal_at_risk",
  "comeback",
  "run_synced",
  "coach",
  "coach_weekly",
  "weekly_report",
  "monthly_report",
] as const;

export type NotificationKind = (typeof NOTIFICATION_KINDS)[number];
export type NotificationPrefs = Record<NotificationKind, boolean>;

export interface KindInfo {
  title: string;
  description: string;
  /** Attiva finché l'utente non la cambia */
  defaultOn: boolean;
}

export const KIND_INFO: Record<NotificationKind, KindInfo> = {
  goal_at_risk: {
    title: "Obiettivo della settimana",
    description: "Giovedì, se sei indietro ma sei ancora in tempo a raggiungerlo.",
    defaultOn: true,
  },
  streak_at_risk: {
    title: "Serie di settimane in pericolo",
    description: "Domenica, se manca poco per non interrompere la serie.",
    defaultOn: true,
  },
  run_synced: {
    title: "Corsa sincronizzata",
    description: "Quando arriva una corsa dall'orologio o da Strava, con il riepilogo. Al massimo una al giorno.",
    defaultOn: false,
  },
  weekly_report: {
    title: "Riepilogo della settimana",
    description: "Lunedì mattina: sedute, km e obiettivo della settimana passata.",
    defaultOn: true,
  },
  recovery: {
    title: "Recupero",
    description: "La mattina, solo se sonno e battito dicono che oggi è meglio andare piano. Serve un orologio collegato.",
    defaultOn: false,
  },
  coach: {
    title: "Coach",
    description: "Quando il Coach finisce di risponderti o ti propone un piano e tu hai già chiuso l'app.",
    defaultOn: true,
  },
  coach_weekly: {
    title: "Check-in settimanale del Coach",
    description: "Il lunedì il Coach analizza la tua settimana e, se serve, propone una modifica al piano. Solo con il Coach attivo.",
    defaultOn: true,
  },
  comeback: {
    title: "Ripartenza dopo una pausa",
    description: "Una sola volta, dopo una settimana senza allenamenti.",
    defaultOn: true,
  },
  monthly_report: {
    title: "Riepilogo del mese",
    description: "Il primo del mese: com'è andato il mese passato.",
    defaultOn: true,
  },
};

export const DEFAULT_PREFS = Object.fromEntries(NOTIFICATION_KINDS.map((k) => [k, KIND_INFO[k].defaultOn])) as NotificationPrefs;

/** Dal JSON salvato: le chiavi sconosciute si ignorano, quelle mancanti prendono il default */
export function parsePrefs(value: unknown): NotificationPrefs {
  const stored = value && typeof value === "object" ? (value as Record<string, unknown>) : {};
  return Object.fromEntries(
    NOTIFICATION_KINDS.map((k) => [k, typeof stored[k] === "boolean" ? (stored[k] as boolean) : DEFAULT_PREFS[k]])
  ) as NotificationPrefs;
}

/** Tipo salvato nella tabella Notification */
export const KIND_TYPE = {
  goal_at_risk: "GOAL_AT_RISK",
  streak_at_risk: "STREAK_AT_RISK",
  run_synced: "RUN_SYNCED",
  weekly_report: "WEEKLY_REPORT",
  recovery: "RECOVERY",
  coach: "COACH",
  coach_weekly: "COACH",
  comeback: "COMEBACK",
  monthly_report: "MONTHLY_REPORT",
} as const satisfies Record<NotificationKind, string>;

export interface PushMessage {
  kind: NotificationKind;
  title: string;
  body: string;
  /** Pagina da aprire al tocco (percorso interno) */
  url: string;
  /** Una notifica per chiave, per sempre */
  dedupeKey: string;
}
