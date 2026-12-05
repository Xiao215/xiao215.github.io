import type { Metadata } from "next";
import Link from "next/link";
import { FileText, Home, Map } from "lucide-react";
import { SiteNav } from "@/components/site-nav";
import { TornPage } from "@/components/torn-page";
import "./not-found.css";

export const metadata: Metadata = {
  title: "Page not found",
};

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-screen w-[calc(100%_-_3rem)] max-w-6xl flex-col py-8 sm:w-[calc(100%_-_5rem)] lg:w-[calc(100%_-_6rem)]">
      <SiteNav />

      <section className="grid min-w-0 flex-1 items-center gap-12 py-14 md:grid-cols-[0.95fr_1.05fr] md:py-20">
        <div className="min-w-0">
          <p className="tp-eyebrow">
            <i aria-hidden="true" />
            404 · Unknown area
          </p>
          <h1 className="tp-title">This page isn&apos;t on the map.</h1>
          <p className="tp-lede">
            The address doesn&apos;t lead anywhere in Xiao&apos;s Tea Pot. Pick a
            waypoint below and head back.
          </p>

          <div className="mt-9 flex flex-wrap gap-3">
            <Link href="/" className="tp-btn">
              <Home className="size-4" aria-hidden="true" />
              Back home
            </Link>
            <Link href="/resume/" className="tp-btn">
              <FileText className="size-4" aria-hidden="true" />
              Resume
            </Link>
            <Link href="/travel/" className="tp-btn">
              <Map className="size-4" aria-hidden="true" />
              Travel
            </Link>
          </div>
        </div>

        <TornPage />
      </section>
    </main>
  );
}
