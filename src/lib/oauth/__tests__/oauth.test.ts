import { describe, expect, it } from "@jest/globals";
import { generateKeyPairSync } from "node:crypto";
import { createLocalJWKSet, exportJWK, jwtVerify, decodeProtectedHeader } from "jose";
import {
  appleCredentials,
  enabledOAuthProviders,
  googleCredentials,
  isRealValue,
} from "../providers";
import { createAppleClientSecret, getAppleClientSecret } from "../apple-secret";
import { crossSiteCallbackCookies, usesSecureCookies } from "../cookies";
import { authErrorMessage } from "../errors";

const { privateKey, publicKey } = generateKeyPairSync("ec", { namedCurve: "P-256" });
const pem = privateKey.export({ type: "pkcs8", format: "pem" }).toString();

const appleEnv = {
  APPLE_CLIENT_ID: "app.bodygrowth.signin",
  APPLE_TEAM_ID: "TEAM123456",
  APPLE_KEY_ID: "KEY1234567",
  APPLE_PRIVATE_KEY: pem.replace(/\n/g, "\\n"),
};

describe("isRealValue", () => {
  it.each(["", "  ", undefined, "<da Google Cloud Console>", "<da GitHub Developer Settings", "changeme"])(
    "scarta %p",
    (value) => expect(isRealValue(value)).toBe(false),
  );
  it("accetta un client id reale", () => {
    expect(isRealValue("123-abc.apps.googleusercontent.com")).toBe(true);
  });
});

describe("provider abilitati", () => {
  it("Google richiede id e secret reali", () => {
    expect(googleCredentials({ GOOGLE_CLIENT_ID: "<da Google Cloud Console>", GOOGLE_CLIENT_SECRET: "x" })).toBeNull();
    expect(googleCredentials({ GOOGLE_CLIENT_ID: "id.apps.googleusercontent.com", GOOGLE_CLIENT_SECRET: "GOCSPX-x" }))
      .toEqual({ clientId: "id.apps.googleusercontent.com", clientSecret: "GOCSPX-x" });
  });

  it("Apple richiede tutte e quattro le variabili e una chiave PEM", () => {
    expect(appleCredentials({ ...appleEnv, APPLE_KEY_ID: "" })).toBeNull();
    expect(appleCredentials({ ...appleEnv, APPLE_PRIVATE_KEY: "abc" })).toBeNull();
    expect(appleCredentials(appleEnv)?.privateKey).toBe(pem.trim());
  });

  it("elenca solo i provider configurati", () => {
    expect(enabledOAuthProviders({})).toEqual([]);
    expect(enabledOAuthProviders({ ...appleEnv, GOOGLE_CLIENT_ID: "a", GOOGLE_CLIENT_SECRET: "b" }))
      .toEqual(["google", "apple"]);
  });
});

describe("client secret Apple", () => {
  const creds = appleCredentials(appleEnv)!;

  it("è un JWT ES256 valido per Apple", async () => {
    const now = Math.floor(Date.now() / 1000);
    const { secret, expiresAt } = await createAppleClientSecret(creds, now);
    const jwk = { ...(await exportJWK(publicKey)), kid: "KEY1234567", alg: "ES256" };
    const { payload } = await jwtVerify(secret, createLocalJWKSet({ keys: [jwk] }), {
      issuer: "TEAM123456",
      audience: "https://appleid.apple.com",
      subject: "app.bodygrowth.signin",
    });
    expect(decodeProtectedHeader(secret)).toEqual({ alg: "ES256", kid: "KEY1234567" });
    expect(payload.exp).toBe(expiresAt);
    expect(expiresAt - now).toBeLessThanOrEqual(60 * 60 * 24 * 180);
  });

  it("riusa il secret finché è valido", async () => {
    expect(await getAppleClientSecret(creds)).toBe(await getAppleClientSecret(creds));
  });
});

describe("cookie per il callback di Apple", () => {
  it("su HTTPS state e nonce sono SameSite=None e Secure", () => {
    const cookies = crossSiteCallbackCookies(true)!;
    for (const key of ["state", "nonce", "callbackUrl", "pkceCodeVerifier"] as const) {
      expect(cookies[key]?.options).toMatchObject({ sameSite: "none", secure: true, httpOnly: true });
      expect(cookies[key]?.name?.startsWith("__Secure-authjs.")).toBe(true);
    }
  });

  it("in HTTP restano i default", () => {
    expect(crossSiteCallbackCookies(false)).toBeUndefined();
  });

  it("riconosce HTTPS", () => {
    expect(usesSecureCookies({ VERCEL: "1" })).toBe(true);
    expect(usesSecureCookies({ NEXTAUTH_URL: "http://localhost:3000" })).toBe(false);
  });
});

describe("messaggi d'errore", () => {
  it("traduce i codici noti e ha un fallback", () => {
    expect(authErrorMessage(null)).toBeNull();
    expect(authErrorMessage("OAuthAccountNotLinked")).toMatch(/già collegata/);
    expect(authErrorMessage("Sconosciuto")).toMatch(/non riuscito/);
  });
});
