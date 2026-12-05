import type { Metadata } from "next";
import { PaimonHi } from "@/components/floating-paimon";
import { PageHeader } from "@/components/page-header";
import { ResumePicker } from "@/components/resume-picker";
import { SiteNav } from "@/components/site-nav";

export const metadata: Metadata = {
  title: "Resume",
  description: "Software and machine learning resumes for Xiao Zhang.",
  openGraph: { title: "Resume", url: "/resume/" },
};

export default function ResumePage() {
  return (
    <main className="mx-auto flex min-h-screen w-[calc(100%_-_3rem)] max-w-6xl flex-col py-8 sm:w-[calc(100%_-_5rem)] lg:w-[calc(100%_-_6rem)]">
      <SiteNav />

      <section className="py-12 sm:py-16">
        <PageHeader
          eyebrow="Resume"
          title="Resume"
          lede="Select a version to preview."
          aside={
            // Paimon waves from the corner on wide screens and sits inline
            // beside the title on phones.
            <>
              <PaimonHi />
              <PaimonHi inline />
            </>
          }
        />

        <ResumePicker />
      </section>
    </main>
  );
}
