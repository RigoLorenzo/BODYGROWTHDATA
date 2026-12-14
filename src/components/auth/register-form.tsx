"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { CONSENT_PATH } from "@/lib/legal";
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
  name: z.string().min(2, "Nome minimo 2 caratteri"),
  email: z.string().email("Email non valida"),
  password: z.string().min(6, "Password minimo 6 caratteri"),
  confirm: z.string(),
}).refine((d) => d.password === d.confirm, {
  message: "Le password non coincidono",
  path: ["confirm"],
});

type FormData = z.infer<typeof schema>;

interface Props {
  /** Codice d'invito al Coach da riprendere dopo il benvenuto (già validato) */
  invite?: string | null;
  /** Provider social configurati sul server */
  providers?: OAuthProviderId[];
}

export function RegisterForm({ invite = null, providers = [] }: Props) {
  const welcome = invite ? `/welcome?invito=${invite}` : "/welcome";
  // Un nuovo account passa sempre dal consenso: il benvenuto (e l'invito) va portato oltre
  const afterSignUp = `${CONSENT_PATH}?next=${encodeURIComponent(welcome)}`;
  const [showPassword, setShowPassword] = useState(false);

  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<FormData>({
    resolver: zodResolver(schema),
  });

  const onSubmit = async (data: FormData) => {
    const res = await fetch("/api/auth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: data.name, email: data.email, password: data.password }),
    });

    if (!res.ok) {
      const err = await res.json();
      toast({ title: "Errore registrazione", description: err.error, variant: "destructive" });
      return;
    }

    await signIn("credentials", {
      email: data.email,
      password: data.password,
      // Prima cosa dopo la registrazione: che tipo di allenamento fai
      callbackUrl: afterSignUp,
    });
  };

  return (
    <Card className="border-border/50 bg-card/50 backdrop-blur">
      <CardHeader className="text-center pb-4">
        <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-primary">
          <Dumbbell className="h-8 w-8 text-primary-foreground" />
        </div>
        <CardTitle className="text-2xl">Crea account</CardTitle>
        <CardDescription>Inizia il tuo percorso fitness oggi</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-3">
          <div>
            <Input placeholder="Nome completo" autoComplete="name" aria-label="Nome" {...register("name")} className="h-11" />
            {errors.name && <p className="text-xs text-destructive-strong mt-1">{errors.name.message}</p>}
          </div>
          <div>
            <Input type="email" placeholder="Email" autoComplete="email" inputMode="email" aria-label="Email" {...register("email")} className="h-11" />
            {errors.email && <p className="text-xs text-destructive-strong mt-1">{errors.email.message}</p>}
          </div>
          <div className="relative">
            <Input
              type={showPassword ? "text" : "password"}
              placeholder="Password (min. 6 caratteri)"
              autoComplete="new-password"
              aria-label="Password"
              {...register("password")}
              className="h-11 pr-10"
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
          <div>
            <Input
              type={showPassword ? "text" : "password"}
              placeholder="Conferma password"
              autoComplete="new-password"
              aria-label="Conferma password"
              {...register("confirm")}
              className="h-11"
            />
            {errors.confirm && <p className="text-xs text-destructive-strong mt-1">{errors.confirm.message}</p>}
          </div>
          <Button type="submit" className="w-full h-11" disabled={isSubmitting}>
            {isSubmitting ? "Registrazione..." : "Crea account"}
          </Button>
        </form>

        <OAuthButtons providers={providers} callbackUrl={afterSignUp} />

        <p className="text-center text-sm text-muted-foreground">
          Hai già un account?{" "}
          <Link href={invite ? `/login?invito=${invite}` : "/login"} className="text-primary hover:underline font-medium">Accedi</Link>
        </p>
        <p className="text-center text-xs text-muted-foreground">
          Continuando dichiari di aver letto l&apos;{" "}
          <Link href="/privacy" className="underline">informativa sulla privacy</Link>.
        </p>
      </CardContent>
    </Card>
  );
}
