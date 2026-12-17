import { describe, expect, it } from "@jest/globals";
import { isEmptyOAuthCallback } from "../empty-callback";

const url = (path: string) => new URL(`https://bodygrowthdata.vercel.app${path}`);

describe("isEmptyOAuthCallback", () => {
  it("riconosce il callback senza parametri del provider", () => {
    expect(isEmptyOAuthCallback(url("/api/auth/callback/google"))).toBe(true);
    expect(isEmptyOAuthCallback(url("/api/auth/callback/google/"))).toBe(true);
  });

  it("lascia passare le risposte vere del provider, anche di errore", () => {
    expect(isEmptyOAuthCallback(url("/api/auth/callback/google?code=abc&state=xyz"))).toBe(false);
    expect(isEmptyOAuthCallback(url("/api/auth/callback/google?error=access_denied"))).toBe(false);
  });

  it("non tocca le altre route di Auth.js", () => {
    expect(isEmptyOAuthCallback(url("/api/auth/session"))).toBe(false);
    expect(isEmptyOAuthCallback(url("/api/auth/signin/google"))).toBe(false);
  });
});
