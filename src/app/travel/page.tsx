import type { Metadata } from "next";
import { TravelPaimon } from "@/components/figures";
import { PageHeader } from "@/components/page-header";
import { SiteFooter } from "@/components/site-footer";
import { SiteNav } from "@/components/site-nav";
import { TravelExplorer } from "@/components/travel-explorer";

export const metadata: Metadata = {
  title: "Travel",
  description:
    "An interactive globe of the cities and routes Xiao Zhang has travelled.",
  openGraph: { title: "Travel", url: "/travel/" },
};

export default function TravelPage() {
  return (
    <main className="mx-auto flex min-h-screen w-[calc(100%_-_3rem)] max-w-6xl flex-col py-8 sm:w-[calc(100%_-_5rem)] lg:w-[calc(100%_-_6rem)]">
      <SiteNav />

      <section className="py-12 sm:py-16">
        <PageHeader
          eyebrow="Travel map"
          title="Places I have been."
          aside={<TravelPaimon />}
        />

        <TravelExplorer />
      </section>

      <SiteFooter />
    </main>
  );
}
