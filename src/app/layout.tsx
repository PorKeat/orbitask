import type { Metadata } from "next";
import Script from "next/script";
import { Plus_Jakarta_Sans } from "next/font/google";

import { Providers } from "@/components/providers";

import "./globals.css";

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-plus-jakarta",
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL(process.env.AUTH_URL ?? "http://localhost:3000"),
  title: "Orbitask — Team boards that move with you",
  description:
    "Plan, track, and ship together with real-time kanban boards, assignments, and effortless file sharing.",
  applicationName: "Orbitask",
  manifest: "/manifest.webmanifest",
  openGraph: {
    type: "website",
    siteName: "Orbitask",
    locale: "en_US",
    title: "Orbitask — Team boards that move with you",
    description:
      "A calm, fast kanban workspace with live collaboration, assignments, and file sharing.",
    images: [
      {
        url: "/brand/orbitask-og.png",
        width: 1200,
        height: 630,
        alt: "Orbitask — Team boards that move with you",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Orbitask — Team boards that move with you",
    description:
      "A calm, fast kanban workspace with live collaboration, assignments, and file sharing.",
    images: [
      {
        url: "/brand/orbitask-og.png",
        width: 1200,
        height: 630,
        alt: "Orbitask — Team boards that move with you",
      },
    ],
  },
};

export const viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f5f7fb" },
    { media: "(prefers-color-scheme: dark)", color: "#090d16" },
  ],
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="en"
      className={`${plusJakarta.variable} h-full`}
      suppressHydrationWarning
    >
      <head>
        <Script
          id="theme-init"
          strategy="beforeInteractive"
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var t=localStorage.getItem("theme");if(t==="system")t=matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light";if(t!=="light"&&t!=="dark")t="dark";var r=document.documentElement;r.classList.toggle("dark",t==="dark");r.style.colorScheme=t;}catch(e){}})();`,
          }}
        />
      </head>
      <body className="min-h-full antialiased" suppressHydrationWarning>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
