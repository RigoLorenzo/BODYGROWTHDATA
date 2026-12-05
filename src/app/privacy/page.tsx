import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { PrivacyPolicy } from "@/components/legal/privacy-policy";
import { privacyController } from "@/lib/legal";

export const metadata = { title: "Privacy" };

/** Pubblica: si legge anche senza account, prima di registrarsi */
export default function PrivacyPage() {
  return (
    <div className="min-h-screen bg-background pt-safe">
      <div className="container mx-auto max-w-2xl space-y-4 px-4 pb-12 pt-3">
        <Link href="/" className="-ml-2 inline-flex h-10 items-center gap-1 rounded-full pr-3 pl-1 text-sm text-muted-foreground active:bg-muted">
          <ChevronLeft className="h-5 w-5" aria-hidden /> BodyGrowth
        </Link>
        <PrivacyPolicy controller={privacyController()} />
      </div>
    </div>
  );
}
