import NextAuth, { type NextAuthConfig } from "next-auth";
import Google from "next-auth/providers/google";
import Apple from "next-auth/providers/apple";
import Credentials from "next-auth/providers/credentials";
import type { Provider } from "next-auth/providers";
import { PrismaAdapter } from "@auth/prisma-adapter";
import { prisma } from "./prisma";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { appleCredentials, googleCredentials } from "./oauth/providers";
import { getAppleClientSecret } from "./oauth/apple-secret";
import { crossSiteCallbackCookies, usesSecureCookies } from "./oauth/cookies";

const credentialsSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6),
});

const credentialsProvider = Credentials({
  name: "Email",
  credentials: {
    email: { label: "Email", type: "email" },
    password: { label: "Password", type: "password" },
  },
  async authorize(credentials) {
    const parsed = credentialsSchema.safeParse(credentials);
    if (!parsed.success) return null;

    const { email, password } = parsed.data;
    const user = await prisma.user.findUnique({ where: { email } });
    if (!user?.password) return null;

    const valid = await bcrypt.compare(password, user.password);
    if (!valid) return null;

    return { id: user.id, email: user.email, name: user.name, image: user.image };
  },
});

/**
 * Solo provider con credenziali reali: uno mancante non compare e non manda
 * l'utente su una pagina d'errore di Google o Apple.
 * Il collegamento per email è sicuro qui: Google e Apple verificano l'indirizzo,
 * così chi si è registrato con email e password ritrova il suo account.
 */
async function oauthProviders(): Promise<Provider[]> {
  const providers: Provider[] = [];

  const google = googleCredentials();
  if (google) {
    providers.push(
      Google({
        ...google,
        allowDangerousEmailAccountLinking: true,
        authorization: { params: { prompt: "select_account" } },
      }),
    );
  }

  const apple = appleCredentials();
  if (apple) {
    providers.push(
      Apple({
        clientId: apple.clientId,
        clientSecret: await getAppleClientSecret(apple),
        allowDangerousEmailAccountLinking: true,
      }),
    );
  }

  return providers;
}

async function authConfig(): Promise<NextAuthConfig> {
  return {
    adapter: PrismaAdapter(prisma),
    trustHost: true,
    providers: [...(await oauthProviders()), credentialsProvider],
    cookies: crossSiteCallbackCookies(usesSecureCookies()),
    session: { strategy: "jwt" },
    callbacks: {
      async session({ session, token }) {
        if (token.sub) session.user.id = token.sub;
        return session;
      },
      async jwt({ token, user }) {
        if (user) token.sub = user.id;
        return token;
      },
    },
    pages: {
      signIn: "/login",
      error: "/login",
    },
  };
}

export const { handlers, auth, signIn, signOut } = NextAuth(authConfig);
