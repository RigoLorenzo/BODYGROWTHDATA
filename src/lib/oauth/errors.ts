/** Messaggi per i codici d'errore che Auth.js passa a /login?error= */
const MESSAGES: Record<string, string> = {
  OAuthAccountNotLinked: "Questa email è già collegata a un altro metodo di accesso. Usa quello con cui ti sei registrato.",
  AccessDenied: "Accesso annullato o non autorizzato.",
  Configuration: "Accesso non disponibile al momento. Riprova più tardi o usa email e password.",
  OAuthCallbackError: "Il provider non ha completato l'accesso. Riprova.",
  OAuthSignInError: "Impossibile avviare l'accesso. Riprova.",
  CallbackRouteError: "Il provider non ha completato l'accesso. Riprova.",
  CredentialsSignin: "Email o password non corretti.",
};

const FALLBACK = "Accesso non riuscito. Riprova o usa email e password.";

export function authErrorMessage(code: string | undefined | null): string | null {
  if (!code) return null;
  return MESSAGES[code] ?? FALLBACK;
}
