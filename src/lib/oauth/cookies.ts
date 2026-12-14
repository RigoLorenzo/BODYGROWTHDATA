import type { NextAuthConfig } from "next-auth";

type CookiesOptions = NonNullable<NextAuthConfig["cookies"]>;

const FIFTEEN_MINUTES = 60 * 15;

/**
 * Apple risponde con un POST da appleid.apple.com (response_mode=form_post):
 * i cookie SameSite=Lax di state, nonce e callbackUrl non verrebbero inviati e
 * l'accesso fallirebbe sempre. Restano httpOnly, Secure e di breve durata.
 * Solo su HTTPS: SameSite=None richiede Secure.
 */
export function crossSiteCallbackCookies(secure: boolean): CookiesOptions | undefined {
  if (!secure) return undefined;
  const options = (maxAge?: number) => ({
    httpOnly: true,
    sameSite: "none" as const,
    path: "/",
    secure: true,
    ...(maxAge ? { maxAge } : {}),
  });
  return {
    state: { name: "__Secure-authjs.state", options: options(FIFTEEN_MINUTES) },
    nonce: { name: "__Secure-authjs.nonce", options: options(FIFTEEN_MINUTES) },
    pkceCodeVerifier: { name: "__Secure-authjs.pkce.code_verifier", options: options(FIFTEEN_MINUTES) },
    callbackUrl: { name: "__Secure-authjs.callback-url", options: options() },
  };
}

/** HTTPS in produzione (Vercel) o se l'URL pubblico è https */
export function usesSecureCookies(env: Record<string, string | undefined> = process.env): boolean {
  if (env.VERCEL === "1") return true;
  const url = env.AUTH_URL ?? env.NEXTAUTH_URL ?? "";
  return url.startsWith("https://");
}
