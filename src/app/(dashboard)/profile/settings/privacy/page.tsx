import Link from "next/link";
import { redirect } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { PrivacySettings } from "@/components/legal/privacy-settings";

export const metadata = { title: "Privacy e dati" };

export default async function PrivacySettingsPage() {
  const session = await auth();
  if (!session) redirect("/login");
  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { id: true, email: true, privacyAcceptedAt: true, coachConsentAt: true },
  });
  if (!user) redirect("/login");

  return (
    <div className="container mx-auto max-w-xl space-y-5 px-4 pb-6 pt-3">
      <div className="flex items-center gap-1">
        <Link href="/profile/settings" aria-label="Torna alle impostazioni" className="-ml-3 flex h-11 w-11 shrink-0 items-center justify-center rounded-full active:bg-muted">
          <ChevronLeft className="h-5 w-5" />
        </Link>
        <h1 className="font-display text-3xl font-bold uppercase tracking-wide">Privacy e dati</h1>
      </div>
      <PrivacySettings
        userId={user.id}
        email={user.email}
        privacyAcceptedAt={user.privacyAcceptedAt?.toISOString() ?? null}
        coachConsentAt={user.coachConsentAt?.toISOString() ?? null}
      />
    </div>
  );
}
