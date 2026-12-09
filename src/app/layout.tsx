import type { Metadata, Viewport } from "next";
import { Libre_Baskerville } from "next/font/google";
import { HoyoBackdrop } from "@/components/hoyo-backdrop";
import { BACKDROP_FRAME_SCRIPT } from "@/components/hoyo-backdrop-frame";
import { CornerSlime } from "@/components/figures";
import { backdropFiles } from "@/lib/backdrop-files";
import { ogImages } from "@/lib/og";
import { siteUrl } from "@/lib/site-data";
import "./globals.css";

// The book's serif, used site-wide for titles and section headings only.
const displaySerif = Libre_Baskerville({
  subsets: ["latin"],
  weight: ["400", "700"],
  style: ["normal", "italic"],
  variable: "--font-display",
});

const siteName = "Xiao's Tea Pot";
// What a shared link says about the site: the fun side, not the CV. The
// quote is Zhongli's "Chat: Journey" voice line from Genshin Impact.
const siteDescription =
  "A cozy little tea pot on the internet, steeping whatever I happen to love. “Every journey has its final day. Don't rush.” (Zhongli)";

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
    images: ogImages,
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
      // The backdrop script below sets a style on <html> before React hydrates.
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: BACKDROP_FRAME_SCRIPT }} />
      </head>
      <body className="min-h-full">
        <HoyoBackdrop files={backdropFiles()} />
        <div className="relative z-10">{children}</div>
        <CornerSlime />
      </body>
    </html>
  );
}
