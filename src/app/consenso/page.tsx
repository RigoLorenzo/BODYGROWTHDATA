import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { needsPrivacyConsent } from "@/lib/legal";
import { ConsentForm } from "@/components/legal/consent-form";
import { safeNext } from "@/lib/redirect-query";

export const metadata = { title: "La tua privacy" };

/** Fuori dai layout dell'app: è il passaggio che li sblocca */
export default async function ConsentPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  // Dove riprendere dopo il consenso (es. benvenuto con invito al Coach): solo percorsi interni
  const next = safeNext((await searchParams).next);
  const session = await auth().catch(() => null);
  if (!session) redirect("/login");
  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { privacyAcceptedAt: true, privacyVersion: true },
  });
  if (user && !needsPrivacyConsent(user)) redirect(next);
  const updated = Boolean(user?.privacyAcceptedAt);

  return (
    <div className="min-h-screen bg-background pt-safe">
      <div className="container mx-auto max-w-md space-y-5 px-4 pb-10 pt-8">
        <div>
          <h1 className="font-display text-4xl font-extrabold uppercase leading-none">La tua privacy</h1>
          <p className="mt-3 text-sm text-muted-foreground">
            {updated
              ? "Abbiamo aggiornato l'informativa: leggila e conferma per continuare."
              : "BodyGrowth tratta dati sulla salute: prima di iniziare ci serve il tuo consenso esplicito."}
          </p>
        </div>
        <ConsentForm next={next} />
      </div>
    </div>
  );
}
