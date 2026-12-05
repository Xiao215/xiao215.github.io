import type { ReactNode } from "react";

/** The centred column every page sits in, with the same side gutters everywhere. */
export function PageShell({ className = "", children }: { className?: string; children: ReactNode }) {
  return (
    <main
      className={`mx-auto flex min-h-screen w-[calc(100%_-_3rem)] max-w-6xl flex-col py-8 sm:w-[calc(100%_-_5rem)] lg:w-[calc(100%_-_6rem)] ${className}`.trim()}
    >
      {children}
    </main>
  );
}
