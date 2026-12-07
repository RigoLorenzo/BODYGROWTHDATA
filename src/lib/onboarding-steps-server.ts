import { isCoachConfigured } from "@/lib/coach/access-rules";
import { isPushConfigured } from "@/lib/notifications/send";
import { stepPosition, type StepPosition, type WelcomeStep } from "@/lib/onboarding-steps";

/** Posizione del passo secondo ciò che questo server supporta */
export const welcomeStep = (step: WelcomeStep): StepPosition =>
  stepPosition(step, { coach: isCoachConfigured(), push: isPushConfigured() });
