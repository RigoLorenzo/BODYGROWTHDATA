import { describe, expect, it } from "@jest/globals";
import { stepPosition, welcomeSteps } from "../onboarding-steps";

describe("passi del benvenuto", () => {
  it("con Coach e notifiche sono quattro", () => {
    expect(welcomeSteps({ coach: true, push: true })).toEqual(["style", "plan", "goal", "push"]);
    expect(stepPosition("goal", { coach: true, push: true })).toEqual({ current: 3, total: 4 });
  });

  it("senza Coach né notifiche restano stile e obiettivo", () => {
    expect(stepPosition("goal", { coach: false, push: false })).toEqual({ current: 2, total: 2 });
  });
});
