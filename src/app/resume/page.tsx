import type { Metadata } from "next";
import { PageHeader } from "@/components/page-header";
import { ResumePicker } from "@/components/resume-picker";
import { SiteFooter } from "@/components/site-footer";
import { SiteNav } from "@/components/site-nav";
import { ogImages } from "@/lib/og";
import { PageShell } from "@/components/page-shell";

export const metadata: Metadata = {
  title: "Resume",
  description: "Software and machine learning resumes for Xiao Zhang.",
  openGraph: { title: "Resume", url: "/resume/", images: ogImages },
};

export default function ResumePage() {
  return (
    <PageShell>
      <SiteNav />

      <section className="py-12 sm:py-16">
        <PageHeader
          eyebrow="Resume"
          title="Resume"
        />

        <ResumePicker />
      </section>

      <SiteFooter />
    </PageShell>
  );
}
