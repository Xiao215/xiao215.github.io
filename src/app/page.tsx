import Image from "next/image";
import Link from "next/link";
import { BookOpen } from "lucide-react";
import { ContactButtons } from "@/components/contact-buttons";
import { ExperienceList } from "@/components/experience-list";
import { FloatingPaimon } from "@/components/floating-paimon";
import { ProjectsSection } from "@/components/projects-section";
import { ResearchSection } from "@/components/research-section";
import { SectionHeading } from "@/components/section-heading";
import { SiteNav } from "@/components/site-nav";
import "./home.css";

export default function Home() {
  return (
    <main
      className="home mx-auto flex min-h-screen w-[calc(100%_-_3rem)] max-w-6xl flex-col py-8 sm:w-[calc(100%_-_5rem)] lg:w-[calc(100%_-_6rem)]"
    >
      <SiteNav />

      <section
        id="top"
        className="grid flex-1 items-center gap-12 py-16 md:grid-cols-[1.1fr_0.9fr] md:py-24"
      >
        <div>
          <p className="tp-eyebrow">
            <i aria-hidden="true" />
            2^127-1
          </p>
          <h1 className="tp-title">Xiao Zhang</h1>
          <div className="mt-6 max-w-2xl space-y-4 text-lg leading-8 text-muted">
            <p>
              I am a software engineer at Google Cloud and a research
              collaborator at Vector Institute. I earned my bachelor&apos;s
              degree from the University of Toronto Engineering Science program,
              majoring in Machine Intelligence, and I continue to work with{" "}
              <a
                href="https://zhijing-jin.com/home/"
                target="_blank"
                rel="noopener noreferrer"
                className="text-accent-strong underline"
              >
                Prof. Zhijing Jin
              </a>
              .
            </p>
            <p>
              My research interests lie in multi-agent systems,
              interpretability, and understanding how and why AI and LLM agents
              behave in particular ways. Currently, I am working on evaluating
              Gmail AI agent quality at Google and building cooperative
              mechanisms for LLM agents.
            </p>
          </div>
          <ContactButtons />
        </div>

        <div className="justify-self-center md:justify-self-end">
          <figure className="hm-polaroid">
            <Image
              src="/book/ui/clip.webp"
              alt=""
              width={57}
              height={81}
              className="hm-clip"
            />
            <Image
              src="/assets/photos/pfp.webp"
              alt="Portrait of Xiao Zhang"
              width={420}
              height={420}
              priority
              className="aspect-square w-64 object-cover sm:w-80"
            />
            <FloatingPaimon />
          </figure>
        </div>
      </section>

      <section id="work" className="hm-sec">
        <SectionHeading n="01" title="Experience" note="My career journey." />
        <ExperienceList />
      </section>

      <ResearchSection />

      <ProjectsSection />

      <section id="book" className="hm-sec">
        <SectionHeading
          n="04"
          title="Little Things"
          note="A book for every year."
        />
        <Link href="/book/" className="hm-shelf">
          <span className="hm-mini" aria-hidden="true">
            <Image
              src="/book/photos/placeholder-square.webp"
              alt=""
              width={600}
              height={600}
            />
            <b>2026</b>
          </span>
          <span className="tp-btn lg">
            <BookOpen className="size-5" aria-hidden="true" strokeWidth={2} />
            <span>Open the bookshelf</span>
          </span>
        </Link>
      </section>

      <footer
        id="contact"
        className="hm-foot flex flex-col gap-4 py-8 text-sm text-muted sm:flex-row sm:items-center sm:justify-between"
      >
        <p>&copy; 2026 Xiao Zhang</p>
        <a
          href="mailto:zhxiao@cs.toronto.edu"
          className="hover:text-accent-strong"
        >
          zhxiao [at] cs [dot] toronto [dot] edu
        </a>
      </footer>
    </main>
  );
}
