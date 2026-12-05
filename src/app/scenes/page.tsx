import type { Metadata } from "next";
import Link from "next/link";
import { SiteNav } from "@/components/site-nav";

export const metadata: Metadata = {
  title: "Scenes",
  description: "Animated scenes from Genshin Impact, rebuilt as small fan pages.",
  robots: { index: false },
};

const scenes = [
  {
    href: "/scenes/shrine/",
    title: "Fortune at the shrine",
    line: "Lumine and Paimon draw a fortune on a festival night.",
  },
  {
    href: "/scenes/theatre/",
    title: "A night at the theatre",
    line: "Lumine and Paimon wait under the stars for the show to begin.",
  },
  {
    href: "/scenes/dragons/",
    title: "Little dragons of Natlan",
    line: "Lumine and Paimon meet six little dragons on a sunny clifftop.",
  },
  {
    href: "/scenes/surprise/",
    title: "Paimon's surprise",
    line: "Paimon has a question for you, and claps when you answer.",
  },
  {
    href: "/scenes/sunset/",
    title: "Sunset over Liyue",
    line: "Lumine watches the sun go down from a floating island.",
  },
  {
    href: "/scenes/fountain/",
    title: "Fountain square",
    line: "Lumine hauls the shopping past a fountain while Paimon cheers.",
  },
  {
    href: "/scenes/moonlight/",
    title: "Moonlit night",
    line: "Lumine and Paimon meet a little moon spirit by the sea.",
  },
  {
    href: "/scenes/aranara/",
    title: "Soup with the Aranara",
    line: "Lumine stirs a pot of soup in the forest for Paimon and the Aranara.",
  },
  {
    href: "/scenes/undersea/",
    title: "Treasure under the sea",
    line: "Lumine and Paimon swim with a seal, a seahorse and a hermit crab.",
  },
  {
    href: "/scenes/water-hall/",
    title: "The hall of water",
    line: "Lumine raises her sword while Paimon reads among floating bubbles.",
  },
  {
    href: "/scenes/sky-fairy/",
    title: "A fairy in the sky temple",
    line: "A sleepy Paimon and Lumine find a fairy among pictures in the clouds.",
  },
  {
    href: "/scenes/moon-sword/",
    title: "Under the moon sword",
    line: "A moon spirit circles a giant sword while Paimon hugs her snacks.",
  },
];

export default function ScenesPage() {
  return (
    <main className="mx-auto flex min-h-screen w-[calc(100%_-_3rem)] max-w-6xl flex-col py-8 sm:w-[calc(100%_-_5rem)] lg:w-[calc(100%_-_6rem)]">
      <SiteNav />
      <section className="py-12 sm:py-16">
        <h1 className="text-4xl font-semibold leading-tight text-foreground sm:text-5xl">Scenes</h1>
        <p className="mt-4 max-w-3xl text-lg leading-8 text-muted">
          Little animated moments from Genshin Impact, one per page.
        </p>
        <ul className="mt-10 grid gap-4 sm:grid-cols-2">
          {scenes.map((s) => (
            <li key={s.href}>
              <Link
                href={s.href}
                className="block rounded-md border border-line/60 bg-surface-soft/72 p-5 transition hover:-translate-y-0.5 hover:border-accent-strong"
              >
                <span className="text-lg font-semibold text-foreground">{s.title}</span>
                <span className="mt-1 block text-muted">{s.line}</span>
              </Link>
            </li>
          ))}
        </ul>
        <p className="mt-10 text-sm text-muted">
          Art and animation © HoYoverse, from the Genshin Impact 2026 review event. Fan pages,
          non-commercial.
        </p>
      </section>
    </main>
  );
}
