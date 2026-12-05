import { describe, expect, it } from "@jest/globals";
import { needsPrivacyConsent, PRIVACY_VERSION } from "..";

describe("consenso privacy", () => {
  it("si chiede se mai dato o dato per una versione precedente", () => {
    expect(needsPrivacyConsent({ privacyAcceptedAt: null, privacyVersion: null })).toBe(true);
    expect(needsPrivacyConsent({ privacyAcceptedAt: new Date(), privacyVersion: "2020-01-01" })).toBe(true);
    expect(needsPrivacyConsent({ privacyAcceptedAt: new Date(), privacyVersion: PRIVACY_VERSION })).toBe(false);
  });
});
