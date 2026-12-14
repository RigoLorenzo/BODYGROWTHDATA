/** Provider OAuth supportati dall'app (oltre a email e password) */
export const OAUTH_PROVIDERS = ["google", "apple"] as const;
export type OAuthProviderId = (typeof OAUTH_PROVIDERS)[number];

type Env = Record<string, string | undefined>;

export interface GoogleCredentials {
  clientId: string;
  clientSecret: string;
}

export interface AppleCredentials {
  /** Services ID creato su Apple Developer (es. app.bodygrowth.signin) */
  clientId: string;
  teamId: string;
  keyId: string;
  /** Contenuto della chiave .p8 (PKCS#8 PEM) */
  privateKey: string;
}

/** Valore utilizzabile: non vuoto e non un segnaposto tipo "<da Google Cloud Console>" */
export function isRealValue(value: string | undefined): value is string {
  if (!value) return false;
  const trimmed = value.trim();
  return trimmed.length > 0 && !/^<.*>?$/.test(trimmed) && !/^(changeme|todo|xxx+)$/i.test(trimmed);
}

/** Le variabili d'ambiente non conservano gli a capo: si accettano anche "\n" letterali */
export function normalizePem(pem: string): string {
  return pem.replace(/\\n/g, "\n").trim();
}

export function googleCredentials(env: Env = process.env): GoogleCredentials | null {
  const { GOOGLE_CLIENT_ID: clientId, GOOGLE_CLIENT_SECRET: clientSecret } = env;
  if (!isRealValue(clientId) || !isRealValue(clientSecret)) return null;
  return { clientId: clientId.trim(), clientSecret: clientSecret.trim() };
}

export function appleCredentials(env: Env = process.env): AppleCredentials | null {
  const {
    APPLE_CLIENT_ID: clientId,
    APPLE_TEAM_ID: teamId,
    APPLE_KEY_ID: keyId,
    APPLE_PRIVATE_KEY: privateKey,
  } = env;
  if (![clientId, teamId, keyId, privateKey].every(isRealValue)) return null;
  if (!privateKey!.includes("PRIVATE KEY")) return null;
  return {
    clientId: clientId!.trim(),
    teamId: teamId!.trim(),
    keyId: keyId!.trim(),
    privateKey: normalizePem(privateKey!),
  };
}

/** Provider con credenziali complete: solo questi compaiono nella pagina di accesso */
export function enabledOAuthProviders(env: Env = process.env): OAuthProviderId[] {
  const enabled: OAuthProviderId[] = [];
  if (googleCredentials(env)) enabled.push("google");
  if (appleCredentials(env)) enabled.push("apple");
  return enabled;
}
