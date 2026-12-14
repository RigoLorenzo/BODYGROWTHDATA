import { SignJWT, importPKCS8 } from "jose";
import type { AppleCredentials } from "./providers";

const APPLE_AUDIENCE = "https://appleid.apple.com";
/** Apple accetta al massimo 6 mesi: si rigenera molto prima */
const SECRET_TTL_SECONDS = 60 * 60 * 24 * 150;
const RENEW_MARGIN_SECONDS = 60 * 60 * 24;

/**
 * Client secret di "Accedi con Apple": un JWT ES256 firmato con la chiave .p8.
 * Generato a runtime così non scade mai in produzione.
 */
export async function createAppleClientSecret(
  creds: AppleCredentials,
  now: number = Math.floor(Date.now() / 1000),
): Promise<{ secret: string; expiresAt: number }> {
  const key = await importPKCS8(creds.privateKey, "ES256");
  const expiresAt = now + SECRET_TTL_SECONDS;
  const secret = await new SignJWT({})
    .setProtectedHeader({ alg: "ES256", kid: creds.keyId })
    .setIssuer(creds.teamId)
    .setSubject(creds.clientId)
    .setAudience(APPLE_AUDIENCE)
    .setIssuedAt(now)
    .setExpirationTime(expiresAt)
    .sign(key);
  return { secret, expiresAt };
}

let cached: { secret: string; expiresAt: number; keyId: string } | null = null;

/** Secret riusato finché non si avvicina la scadenza */
export async function getAppleClientSecret(creds: AppleCredentials): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  if (cached && cached.keyId === creds.keyId && cached.expiresAt - RENEW_MARGIN_SECONDS > now) {
    return cached.secret;
  }
  const fresh = await createAppleClientSecret(creds, now);
  cached = { ...fresh, keyId: creds.keyId };
  return fresh.secret;
}
