import type { Metadata, Viewport } from "next";
import { Inter, Barlow_Condensed } from "next/font/google";
import "./globals.css";
import { Providers } from "@/components/providers";
import { Toaster } from "@/components/ui/toaster";
import { PwaRegister } from "@/components/pwa-register";
import { InstallPrompt } from "@/components/pwa/install-prompt";
import { UpdateNotice } from "@/components/update-notice";
import { Analytics } from "@vercel/analytics/next";
import { ThemeSync } from "@/components/theme-sync";
import { themeBootScript } from "@/lib/theme";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-geist-sans",
  display: "swap",
});

// Titoli e numeri: condensato sportivo, leggibile anche a colpo d'occhio in palestra
const display = Barlow_Condensed({
  subsets: ["latin"],
  weight: ["600", "700", "800"],
  variable: "--font-display",
  display: "swap",
});

const SITE_URL = (process.env.APP_URL ?? "https://bodygrowthdata.vercel.app").replace(/\/$/, "");
const SITE_NAME = "BodyGrowth";
const SITE_TITLE = "BodyGrowth — Palestra, corsa e recupero";
const SITE_DESCRIPTION =
  "Allenamenti in palestra, corsa e recupero: progressi, record e statistiche in un posto solo.";
// Cambiarla quando cambiano le icone: browser e iOS le tengono in cache per URL
const ICON_VERSION = "2";
const withVersion = (path: string) => `${path}?v=${ICON_VERSION}`;

const OG_IMAGE = {
  url: "/og-image.png",
  width: 1200,
  height: 630,
  alt: "BodyGrowth — Palestra, corsa e recupero",
  type: "image/png",
};

export const metadata: Metadata = {
  // Rende assoluti gli URL di og:image e twitter:image, richiesti dai crawler di anteprima
  metadataBase: new URL(SITE_URL),
  applicationName: SITE_NAME,
  title: {
    default: SITE_TITLE,
    template: "%s | BodyGrowth",
  },
  description: SITE_DESCRIPTION,
  keywords: ["fitness", "workout tracker", "strength training", "powerlifting", "progressive overload"],
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "BodyGrowth",
    startupImage: withVersion("/apple-touch-icon.png"),
  },
  openGraph: {
    type: "website",
    locale: "it_IT",
    url: "/",
    siteName: SITE_NAME,
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
    images: [OG_IMAGE],
  },
  twitter: {
    card: "summary_large_image",
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
    images: [OG_IMAGE.url],
  },
  icons: {
    apple: withVersion("/apple-touch-icon.png"),
    shortcut: withVersion("/favicon.ico"),
    icon: [
      { url: withVersion("/favicon.ico"), sizes: "any" },
      { url: withVersion("/favicon-32.png"), sizes: "32x32", type: "image/png" },
      { url: withVersion("/icon-192.png"), sizes: "192x192", type: "image/png" },
      { url: withVersion("/icon-512.png"), sizes: "512x512", type: "image/png" },
    ],
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  // Contenuto fino ai bordi: le aree sicure sono gestite con env(safe-area-inset-*)
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#000000" },
  ],
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="it" suppressHydrationWarning className={`${inter.variable} ${display.variable}`}>
      <head>
        {/* Tema applicato prima del primo disegno: niente lampo chiaro/scuro */}
        <script dangerouslySetInnerHTML={{ __html: themeBootScript }} />
      </head>
      <body className="min-h-screen bg-background font-sans antialiased">
        {/* Fondo sotto la barra di stato, così il contenuto che scorre non ci passa dietro */}
        <div aria-hidden className="pointer-events-none fixed inset-x-0 top-0 z-[70] h-[env(safe-area-inset-top)] bg-background" />
        <Providers>
          {children}
          <Toaster />
          <PwaRegister />
          <InstallPrompt />
          <UpdateNotice />
          <ThemeSync />
        </Providers>
        <Analytics />
      </body>
    </html>
  );
}
