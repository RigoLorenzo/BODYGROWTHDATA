import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { isCoachConfigured } from "@/lib/coach/access-rules";
import { normalizeInviteCode } from "@/lib/coach/invite-code";
import { WELCOME_GOAL_PATH } from "@/lib/routes";
import { welcomeStep } from "@/lib/onboarding-steps-server";
import { WelcomePlan } from "@/components/plan-import/welcome-plan";

export const metadata = { title: "Il tuo piano" };

interface Props {
  searchParams: Promise<{ invito?: string; import?: string }>;
}

/** Benvenuto, secondo passo: chi ha già un piano lo carica subito (saltabile) */
export default async function WelcomePlanPage({ searchParams }: Props) {
  const session = await auth().catch(() => null);
  if (!session) redirect("/login");
  const params = await searchParams;
  const invite = normalizeInviteCode(params.invito);
  const goalStep = `${WELCOME_GOAL_PATH}${invite ? `?invito=${encodeURIComponent(invite)}` : ""}`;
  if (!isCoachConfigured()) redirect(goalStep);
  return <WelcomePlan next={goalStep} resuming={Boolean(params.import)} step={welcomeStep("plan")} />;
}
