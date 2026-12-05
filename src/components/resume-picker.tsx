"use client";

import { useState } from "react";
import { ExternalLink } from "lucide-react";
import { resumes } from "@/lib/site-data";
import { Emblem, FrameCorner } from "@/components/teyvat-art";

const BLURB: Record<string, string> = {
  software: "For engineering roles",
  "machine-learning": "For research roles",
};

export function ResumePicker() {
  const [selectedSlug, setSelectedSlug] = useState(resumes[0].slug);
  const selectedResume =
    resumes.find((resume) => resume.slug === selectedSlug) ?? resumes[0];

  return (
    <>
      {/* The versions as emblem cards: a cog for software, an orbiting star
          for machine learning. */}
      <div className="mb-8 flex flex-wrap items-end gap-4">
        <div role="tablist" aria-label="Resume version" className="flex flex-wrap gap-3">
          {resumes.map((resume) => {
            const active = resume.slug === selectedSlug;

            return (
              <button
                key={resume.slug}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setSelectedSlug(resume.slug)}
                className={`rs-pick${active ? " on" : ""}`}
              >
                <Emblem
                  kind={resume.slug === "software" ? "software" : "ml"}
                  lit={active}
                  className="rs-pick-art"
                />
                <span className="rs-pick-name">{resume.name}</span>
                <span className="rs-pick-sub">{BLURB[resume.slug]}</span>
              </button>
            );
          })}
        </div>
        <a
          href={selectedResume.viewHref}
          target="_blank"
          rel="noopener noreferrer"
          className="tp-btn"
        >
          <ExternalLink className="size-4" aria-hidden="true" />
          Open in new tab
        </a>
      </div>

      {/* The PDF in an ornate frame. */}
      <div className="rs-frame">
        <FrameCorner className="rs-corner tl" />
        <FrameCorner className="rs-corner tr" />
        <FrameCorner className="rs-corner bl" />
        <FrameCorner className="rs-corner br" />
        <iframe
          key={selectedResume.slug}
          src={selectedResume.href}
          className="relative block min-h-[720px] w-full rounded-sm bg-white"
          allow="autoplay"
          title={`${selectedResume.name} resume`}
        />
      </div>
    </>
  );
}
