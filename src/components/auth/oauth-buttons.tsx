"use client";

import { useState, type ComponentType } from "react";
import { signIn } from "next-auth/react";
import { Button } from "@/components/ui/button";
import type { OAuthProviderId } from "@/lib/oauth/providers";

function GoogleIcon() {
  return (
    <svg viewBox="0 0 24 24" className="mr-2 h-4 w-4" aria-hidden="true">
      <path fill="#4285F4" d="M23.52 12.27c0-.85-.08-1.67-.22-2.45H12v4.63h6.46a5.52 5.52 0 0 1-2.4 3.62v3h3.88c2.27-2.09 3.58-5.17 3.58-8.8Z" />
      <path fill="#34A853" d="M12 24c3.24 0 5.96-1.07 7.94-2.9l-3.88-3.02c-1.07.72-2.45 1.15-4.06 1.15-3.12 0-5.77-2.11-6.71-4.95H1.28v3.11A12 12 0 0 0 12 24Z" />
      <path fill="#FBBC05" d="M5.29 14.28a7.2 7.2 0 0 1 0-4.56V6.61H1.28a12 12 0 0 0 0 10.78l4.01-3.11Z" />
      <path fill="#EA4335" d="M12 4.77c1.76 0 3.34.61 4.59 1.8l3.44-3.44A11.97 11.97 0 0 0 1.28 6.61l4.01 3.11C6.23 6.88 8.88 4.77 12 4.77Z" />
    </svg>
  );
}

function AppleIcon() {
  return (
    <svg viewBox="0 0 24 24" className="mr-2 h-4 w-4" aria-hidden="true" fill="currentColor">
      <path d="M16.37 12.73c-.02-2.4 1.96-3.56 2.05-3.62a4.43 4.43 0 0 0-3.47-1.88c-1.46-.15-2.87.87-3.61.87-.76 0-1.9-.85-3.13-.83a4.63 4.63 0 0 0-3.9 2.38c-1.68 2.9-.43 7.18 1.19 9.53.8 1.15 1.74 2.44 2.97 2.39 1.2-.05 1.65-.77 3.1-.77 1.43 0 1.85.77 3.1.74 1.29-.02 2.1-1.16 2.88-2.32a10.1 10.1 0 0 0 1.31-2.69 4.17 4.17 0 0 1-2.49-3.8ZM14.02 5.69A4.2 4.2 0 0 0 15 2.67a4.29 4.29 0 0 0-2.78 1.44 4 4 0 0 0-1 2.91 3.55 3.55 0 0 0 2.8-1.33Z" />
    </svg>
  );
}

const PROVIDERS: Record<OAuthProviderId, { label: string; Icon: ComponentType }> = {
  google: { label: "Continua con Google", Icon: GoogleIcon },
  apple: { label: "Continua con Apple", Icon: AppleIcon },
};

interface Props {
  providers: OAuthProviderId[];
  callbackUrl: string;
}

/** Pulsanti di accesso social; nulla se nessun provider è configurato */
export function OAuthButtons({ providers, callbackUrl }: Props) {
  const [loading, setLoading] = useState<OAuthProviderId | null>(null);
  if (providers.length === 0) return null;

  const handleClick = async (provider: OAuthProviderId) => {
    setLoading(provider);
    try {
      await signIn(provider, { callbackUrl });
    } catch {
      setLoading(null);
    }
  };

  return (
    <>
      <div className="relative">
        <div className="absolute inset-0 flex items-center">
          <span className="w-full border-t border-border" />
        </div>
        <div className="relative flex justify-center text-xs uppercase">
          <span className="bg-card px-2 text-muted-foreground">oppure</span>
        </div>
      </div>

      <div className="space-y-2">
        {providers.map((id) => {
          const { label, Icon } = PROVIDERS[id];
          return (
            <Button
              key={id}
              type="button"
              variant="outline"
              className="w-full h-11"
              onClick={() => handleClick(id)}
              disabled={loading !== null}
            >
              <Icon />
              {loading === id ? "Connessione..." : label}
            </Button>
          );
        })}
      </div>
    </>
  );
}
