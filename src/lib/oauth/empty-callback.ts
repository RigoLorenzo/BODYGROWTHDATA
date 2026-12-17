/**
 * Un callback OAuth senza parametri non arriva dal provider: è iOS che riapre
 * l'ultimo URL della PWA, un "Indietro" o un ricaricamento dopo l'accesso.
 * Auth.js lo tratta come errore ("iss" missing) e mostra "Accesso non riuscito"
 * anche a chi è già dentro: meglio rimandarlo al login, che porta alla Home
 * se la sessione c'è già.
 */
const CALLBACK_PATH = /^\/api\/auth\/callback\/[^/]+\/?$/;
const PROVIDER_PARAMS = ["code", "state", "error", "iss"];

export function isEmptyOAuthCallback(url: URL): boolean {
  if (!CALLBACK_PATH.test(url.pathname)) return false;
  return !PROVIDER_PARAMS.some((key) => url.searchParams.has(key));
}
