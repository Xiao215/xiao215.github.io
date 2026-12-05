import type { Metadata } from "next";
import { PageHeader } from "@/components/page-header";
import { ResumePicker } from "@/components/resume-picker";
import { SiteFooter } from "@/components/site-footer";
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
        />

        <ResumePicker />
      </section>

      <SiteFooter />
    </main>
  );
}
