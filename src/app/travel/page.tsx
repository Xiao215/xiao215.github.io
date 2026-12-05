import type { Metadata } from "next";
import { TravelPaimon } from "@/components/figures";
import { PageHeader } from "@/components/page-header";
import { SiteFooter } from "@/components/site-footer";
import { SiteNav } from "@/components/site-nav";
import { TravelExplorer } from "@/components/travel-explorer";
import { ogImages } from "@/lib/og";
import { PageShell } from "@/components/page-shell";

export const metadata: Metadata = {
  title: "Travel",
  description:
    "An interactive globe of the cities and routes Xiao Zhang has travelled.",
  openGraph: { title: "Travel", url: "/travel/", images: ogImages },
};

export default function TravelPage() {
  return (
    <PageShell>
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
    </PageShell>
  );
}
