import Image from "next/image";
import { ExternalLink, FileText } from "lucide-react";
import { FaAndroid, FaApple, FaGithub } from "react-icons/fa6";
import { projects } from "@/lib/site-data";
import { SectionHeading } from "./section-heading";

const iconClassName = "size-4 shrink-0";

function LinkIcon({ icon }: { icon: string }) {
  if (icon === "github") {
    return <FaGithub className={iconClassName} aria-hidden="true" />;
  }

  if (icon === "docs") {
    return (
      <FileText className={iconClassName} aria-hidden="true" strokeWidth={2} />
    );
  }

  return (
    <ExternalLink className={iconClassName} aria-hidden="true" strokeWidth={2} />
  );
}

// The card's top edge is torn like the book's paper. Seeded, so the server
// and the browser draw the same edge.
function tearEdge(seed: number) {
  let s = seed;
  const rnd = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
  let p = "0 100%,";
  for (let x = 0; x < 100; x += 0.7 + rnd() * 0.7) {
    const y = 4 + rnd() * 5 + (rnd() < 0.08 ? 4 : 0);
    p += `${x.toFixed(2)}% ${y.toFixed(2)}px,`;
  }
  return `polygon(${p}100% 6px,100% 100%)`;
}

export function ProjectsSection() {
  return (
    <section id="projects" className="hm-sec">
      <SectionHeading
        n="03"
        title="Projects"
        note="Things I build for myself, then keep using."
      />

      <div className="space-y-6">
        {projects.map((project, i) => (
          <article
            key={project.slug}
            className="hm-torn"
            style={{ ["--tear" as string]: tearEdge(7 + i * 13) }}
          >
            <div className="hm-torn-body">
              <a
                href={project.links[0].href}
                target="_blank"
                rel="noopener noreferrer"
                className="hm-shot"
              >
                <i className="tape l" aria-hidden="true" />
                <i className="tape r" aria-hidden="true" />
                <Image
                  src={project.image.src}
                  alt={project.image.alt}
                  width={project.image.width}
                  height={project.image.height}
                  className="block h-auto w-full"
                />
              </a>

              <div className="min-w-0">
                <p className="tp-eyebrow sm">
                  <i aria-hidden="true" />
                  {project.status} · {project.date}
                </p>
                <h3>{project.name}</h3>
                <p className="hm-tagline">{project.tagline}</p>
                <p className="hm-sum">{project.summary}</p>

                <div className="hm-links">
                  {project.links.map((link) =>
                    link.icon === "phone" ? (
                      <a
                        key={link.href}
                        href={link.href}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={link.label}
                        title={link.label}
                        className="tp-btn sm"
                      >
                        <FaApple className={iconClassName} aria-hidden="true" />
                        <FaAndroid
                          className={iconClassName}
                          aria-hidden="true"
                        />
                      </a>
                    ) : (
                      <a
                        key={link.href}
                        href={link.href}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="tp-btn sm"
                      >
                        <LinkIcon icon={link.icon} />
                        <span>{link.label}</span>
                      </a>
                    ),
                  )}
                </div>
              </div>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
