import { FaGithub, FaRegFilePdf } from "react-icons/fa6";
import { SiArxiv } from "react-icons/si";
import { research } from "@/lib/site-data";
import { ReadingPaimon } from "./figures";
import { SectionHeading } from "./section-heading";

const iconClassName = "size-4 shrink-0";

export function ResearchSection() {
  return (
    <section id="research" className="hm-sec">
      <SectionHeading
        n="02"
        title="Research"
        note="Publications and research work."
      />

      <div className="space-y-6">
        {research.map((paper, i) => (
          <article key={paper.href} className="hm-paper">
            <div className="hm-paper-top">
              <span>{paper.venue}</span>
              <i aria-hidden="true" />
              <span>{paper.detail}</span>
            </div>
            <h3>{paper.title}</h3>
            <p className="hm-authors">{paper.authors}</p>
            {/* Paimon sits in the corner of the first paper, puzzling over it. */}
            <div
              className={i === 0 ? "hm-paper-body has-reader" : "hm-paper-body"}
            >
              <p>{paper.summary}</p>

              <div className="hm-paper-foot">
                <div className="hm-tags">
                  {paper.tags.map((tag) => (
                    <span key={tag}>{tag}</span>
                  ))}
                </div>

                <div className="hm-links">
                  <a
                    href={paper.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="tp-btn sm"
                  >
                    <SiArxiv className={iconClassName} aria-hidden="true" />
                    <span>arXiv</span>
                  </a>
                  <a
                    href={paper.pdfHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="tp-btn sm"
                  >
                    <FaRegFilePdf
                      className={iconClassName}
                      aria-hidden="true"
                    />
                    <span>PDF</span>
                  </a>
                  {paper.codeHref ? (
                    <a
                      href={paper.codeHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="tp-btn sm"
                    >
                      <FaGithub className={iconClassName} aria-hidden="true" />
                      <span>Code</span>
                    </a>
                  ) : null}
                </div>
              </div>
              {i === 0 && <ReadingPaimon />}
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
