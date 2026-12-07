import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { invitePath, normalizeInviteCode } from "@/lib/coach/invite-code";
import { WelcomePush } from "@/components/notifications/welcome-push";
import { welcomeStep } from "@/lib/onboarding-steps-server";

export const metadata = { title: "Notifiche" };

interface Props {
  searchParams: Promise<{ invito?: string }>;
}

/** Benvenuto, ultimo passo: le notifiche, attive con un tocco */
export default async function WelcomePushPage({ searchParams }: Props) {
  const session = await auth().catch(() => null);
  if (!session) redirect("/login");
  const invite = normalizeInviteCode((await searchParams).invito);
  return <WelcomePush next={invite ? invitePath(invite) : "/dashboard"} position={welcomeStep("push")} />;
}
