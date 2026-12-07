/** Passi del benvenuto, nell'ordine. Piano e notifiche ci sono solo se il server li supporta. */
export type WelcomeStep = "style" | "plan" | "goal" | "push";

export interface WelcomeFeatures {
  /** Coach configurato: si può caricare un piano da file */
  coach: boolean;
  /** Chiavi VAPID presenti: si possono attivare le notifiche */
  push: boolean;
}

export interface StepPosition {
  current: number;
  total: number;
}

export function welcomeSteps({ coach, push }: WelcomeFeatures): WelcomeStep[] {
  return ["style", ...(coach ? (["plan"] as const) : []), "goal", ...(push ? (["push"] as const) : [])];
}

/** "Passo 2 di 4": posizione di un passo nel benvenuto */
export function stepPosition(step: WelcomeStep, features: WelcomeFeatures): StepPosition {
  const steps = welcomeSteps(features);
  return { current: Math.max(1, steps.indexOf(step) + 1), total: steps.length };
}
