import { describe, expect, it } from "@jest/globals";
import { installPlatform, isSnoozed } from "../install";

const UA = {
  iosSafari:
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1",
  iosChrome:
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0.6778.73 Mobile/15E148 Safari/604.1",
  iosInstagram:
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 357.0.0.25.101",
  android:
    "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36",
  mac: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15",
};

describe("installPlatform", () => {
  it("riconosce l'app già installata", () => {
    expect(installPlatform(UA.iosSafari, true)).toBe("installed");
  });

  it("distingue Safari dagli altri browser su iPhone", () => {
    expect(installPlatform(UA.iosSafari, false)).toBe("ios-safari");
    expect(installPlatform(UA.iosChrome, false)).toBe("ios-browser");
  });

  it("riconosce i browser interni delle app", () => {
    expect(installPlatform(UA.iosInstagram, false)).toBe("in-app");
  });

  it("usa il prompt del browser su Android e desktop", () => {
    expect(installPlatform(UA.android, false)).toBe("prompt");
    expect(installPlatform(UA.mac, false)).toBe("prompt");
  });

  it("tratta l'iPad che si presenta come Mac come iOS", () => {
    expect(installPlatform(UA.mac, false, true)).toBe("ios-safari");
  });
});

describe("isSnoozed", () => {
  it("è attivo solo prima della scadenza", () => {
    expect(isSnoozed(String(2000), 1000)).toBe(true);
    expect(isSnoozed(String(500), 1000)).toBe(false);
    expect(isSnoozed(null, 1000)).toBe(false);
    expect(isSnoozed("abc", 1000)).toBe(false);
  });
});
