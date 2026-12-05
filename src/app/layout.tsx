import type { Metadata, Viewport } from "next";
import { Libre_Baskerville } from "next/font/google";
import { HoyoBackdrop } from "@/components/hoyo-backdrop";
import { SiteSlimeCompanion } from "@/components/slime-companion";
import "./globals.css";

// The book's serif, used site-wide for titles and section headings only.
const displaySerif = Libre_Baskerville({
  subsets: ["latin"],
  weight: ["400", "700"],
  style: ["normal", "italic"],
  variable: "--font-display",
});

export const siteUrl = "https://xiao215.github.io";
const siteName = "Xiao's Tea Pot";
const siteDescription =
  "Xiao Zhang is a software engineer at Google Cloud and a research collaborator at Vector Institute working on LLM agents.";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: siteName,
    template: `%s · ${siteName}`,
  },
  description: siteDescription,
  manifest: "/manifest.json",
  icons: {
    icon: "/assets/logo/webicon.svg",
    shortcut: "/assets/logo/webicon.svg",
    apple: "/assets/logo/logo.png",
  },
  openGraph: {
    title: siteName,
    description: siteDescription,
    siteName,
    type: "website",
    url: "/",
    images: [
      {
        url: "/assets/photos/pfp.webp",
        width: 420,
        height: 420,
        alt: "Portrait of Xiao Zhang",
      },
    ],
  },
  twitter: {
    card: "summary",
  },
};

export const viewport: Viewport = {
  themeColor: "#282C34",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${displaySerif.variable} h-full antialiased`}
    >
      <body className="min-h-full">
        <HoyoBackdrop />
        <div className="relative z-10">{children}</div>
        <SiteSlimeCompanion />
      </body>
    </html>
  );
}
