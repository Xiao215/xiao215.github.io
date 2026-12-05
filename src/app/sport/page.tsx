import type { Metadata } from "next";
import { SiteNav } from "@/components/site-nav";
import { SlimePlaydate } from "@/components/slime-playdate";

export const metadata: Metadata = {
  title: "Sport",
  description:
    "Badminton, basketball and tennis on Xiao Zhang's site, and a slime to throw them at.",
  openGraph: { title: "Sport", url: "/sport/" },
  // Hidden for now: out of the nav and sitemap, and not indexed. The page
  // still works for anyone with the link.
  robots: { index: false, follow: false },
};

export default function SportPage() {
  return (
    <main className="mx-auto flex min-h-screen w-[calc(100%_-_3rem)] max-w-6xl flex-col py-8 sm:w-[calc(100%_-_5rem)] lg:w-[calc(100%_-_6rem)]">
      <SiteNav />

      <section className="py-12 sm:py-16">
        <div className="mb-8 max-w-3xl">
          <p className="font-mono text-sm uppercase text-accent-strong">
            Sport
          </p>
          <h1 className="mt-3 text-4xl font-semibold leading-tight text-foreground sm:text-5xl">
            Badminton, basketball, tennis.
          </h1>
          <p className="mt-4 text-lg leading-8 text-muted">
            The three I play. Grab one and throw it at the slime.
          </p>
        </div>

        <SlimePlaydate />
      </section>
    </main>
  );
}
