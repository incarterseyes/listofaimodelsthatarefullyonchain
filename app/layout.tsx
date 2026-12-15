import type { Metadata, Viewport } from "next";
import { IBM_Plex_Mono } from "next/font/google";
import { RegistryAnalytics } from "@/components/RegistryAnalytics";
import { version } from "@/package.json";
import "./globals.css";

const ibmPlexMono = IBM_Plex_Mono({
  weight: ["400", "500", "600"],
  subsets: ["latin"],
  variable: "--font-mono",
  display: "swap",
});

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/$/, "");
const DESCRIPTION =
  "Explore neural networks that run using only code and data from Ethereum or BNB Smart Chain. Try a model in your browser without a wallet.";

const SITE_NAME = "listofaimodelsthatarefullyonchain.com";
const SOCIAL_IMAGE = `/og.png?v=${version}`;

export const metadata: Metadata = {
  ...(SITE_URL ? { metadataBase: new URL(SITE_URL) } : {}),
  title: SITE_NAME,
  description: DESCRIPTION,
  ...(SITE_URL ? { alternates: { canonical: "/" } } : {}),
  openGraph: {
    title: SITE_NAME,
    description: DESCRIPTION,
    ...(SITE_URL ? { url: SITE_URL } : {}),
    siteName: SITE_NAME,
    type: "website",
    images: [
      {
        url: SOCIAL_IMAGE,
        width: 1200,
        height: 630,
        alt: "listofaimodelsthatarefullyonchain.com: Onchain Neural Network Registry",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: SITE_NAME,
    description: DESCRIPTION,
    images: [SOCIAL_IMAGE],
  },
};

export const viewport: Viewport = {
  themeColor: "#0a0a0a",
  colorScheme: "dark",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className={ibmPlexMono.variable}>
      <head>
        <link rel="help" type="text/markdown" href="/AGENTS.md" title="Guide for AI agents" />
      </head>
      <body>
        <a className="skip-link" href="#content">
          SKIP TO CONTENT
        </a>
        {children}
        <RegistryAnalytics />
      </body>
    </html>
  );
}
