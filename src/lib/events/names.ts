import { z } from "zod";

/**
 * Eventi di prodotto. Quelli del server partono dalle API (affidabili anche
 * offline: si registrano quando la richiesta arriva); quelli del client solo
 * per gesti che il server non vede.
 */
export const SERVER_EVENTS = ["session_started", "session_completed", "session_abandoned"] as const;
export const CLIENT_EVENTS = ["app_opened", "session_minimized"] as const;

export type ServerEvent = (typeof SERVER_EVENTS)[number];
export type ClientEvent = (typeof CLIENT_EVENTS)[number];
export type EventName = ServerEvent | ClientEvent;

/** Proprietà piatte e piccole: niente testo libero né dati sulla salute */
export type EventProps = Record<string, string | number | boolean | null>;

const propValue = z.union([z.string().max(60), z.number().finite(), z.boolean(), z.null()]);

export const clientEventSchema = z.object({
  name: z.enum(CLIENT_EVENTS),
  props: z
    .record(z.string().max(40), propValue)
    .refine((p) => Object.keys(p).length <= 8, "Troppe proprietà")
    .optional(),
});
