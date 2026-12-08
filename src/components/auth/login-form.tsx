"use client";

import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { signIn } from "next-auth/react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dumbbell, Eye, EyeOff } from "lucide-react";
import { toast } from "@/hooks/use-toast";
import { OAuthButtons } from "@/components/auth/oauth-buttons";
import type { OAuthProviderId } from "@/lib/oauth/providers";

const schema = z.object({
  email: z.string().email("Email non valida"),
  password: z.string().min(1, "Password richiesta"),
});

type FormData = z.infer<typeof schema>;

interface Props {
  /** Codice d'invito al Coach da riprendere dopo l'accesso (già validato) */
  invite?: string | null;
  /** Provider social configurati sul server */
  providers?: OAuthProviderId[];
  /** Messaggio dell'ultimo accesso non riuscito (da ?error=) */
  error?: string | null;
}

export function LoginForm({ invite = null, providers = [], error = null }: Props) {
  const next = invite ? `/invito/${invite}` : "/dashboard";
  const [showPassword, setShowPassword] = useState(false);

  useEffect(() => {
    if (error) toast({ title: "Accesso non riuscito", description: error, variant: "destructive" });
  }, [error]);

  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<FormData>({
    resolver: zodResolver(schema),
  });

  const onSubmit = async (data: FormData) => {
    const result = await signIn("credentials", {
      email: data.email,
      password: data.password,
      redirect: false,
    });

    if (result?.error) {
      toast({ title: "Accesso negato", description: "Email o password non corretti", variant: "destructive" });
    } else {
      window.location.href = next;
    }
  };

  return (
    <Card className="border-border/50 bg-card/50 backdrop-blur">
      <CardHeader className="text-center pb-4">
        <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-primary">
          <Dumbbell className="h-8 w-8 text-primary-foreground" />
        </div>
        <CardTitle className="text-2xl">Accedi a BodyGrowth</CardTitle>
        <CardDescription>Traccia i progressi, supera i limiti</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-3">
          <div>
            <Input
              type="email"
              placeholder="Email"
              {...register("email")}
              className="h-11"
              autoComplete="email"
            />
            {errors.email && <p className="text-xs text-destructive-strong mt-1">{errors.email.message}</p>}
          </div>
          <div className="relative">
            <Input
              type={showPassword ? "text" : "password"}
              placeholder="Password"
              {...register("password")}
              className="h-11 pr-10"
              autoComplete="current-password"
            />
            <button
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              aria-label={showPassword ? "Nascondi password" : "Mostra password"}
              className="absolute right-0 top-0 flex h-11 w-11 items-center justify-center text-muted-foreground"
            >
              {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
            {errors.password && <p className="text-xs text-destructive-strong mt-1">{errors.password.message}</p>}
          </div>
          <Button type="submit" className="w-full h-11" disabled={isSubmitting}>
            {isSubmitting ? "Accesso in corso..." : "Accedi"}
          </Button>
        </form>

        <OAuthButtons providers={providers} callbackUrl={next} />

        <p className="text-center text-sm text-muted-foreground">
          Non hai un account?{" "}
          <Link href={invite ? `/register?invito=${invite}` : "/register"} className="text-primary hover:underline font-medium">
            Registrati gratis
          </Link>
        </p>
        <p className="text-center text-xs text-muted-foreground">
          Continuando dichiari di aver letto l&apos;{" "}
          <Link href="/privacy" className="underline">informativa sulla privacy</Link>.
        </p>
      </CardContent>
    </Card>
  );
}
