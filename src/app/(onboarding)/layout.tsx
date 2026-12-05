import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { CONSENT_PATH, needsPrivacyConsent } from "@/lib/legal";

/** Pagine d'ingresso: solo per chi è collegato, senza la barra in basso */
export default async function OnboardingLayout({ children }: { children: React.ReactNode }) {
  const session = await auth().catch(() => null);
  if (!session) redirect("/login");
  const user = await prisma.user
    .findUnique({ where: { id: session.user.id }, select: { privacyAcceptedAt: true, privacyVersion: true } })
    .catch(() => undefined);
  if (user && needsPrivacyConsent(user)) redirect(CONSENT_PATH);
  return <div className="min-h-screen bg-background pt-safe">{children}</div>;
}
