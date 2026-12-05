"use client";

import { useEffect, useRef } from "react";
import { SiteNav } from "@/components/site-nav";

// The book is plain DOM and WebGL driven by almanac.ts; React only mounts it,
// plus the site's own nav bar floating over the rooms.
export function BookApp({ className = "" }: { className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const navRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = ref.current;
    if (!root) return;
    let dispose: (() => void) | null = null;
    let gone = false;
    import("./almanac").then(({ mountAlmanac }) => {
      if (!gone) dispose = mountAlmanac(root);
    });
    // The book's own buttons sit just under the nav, however tall it wraps.
    const nav = navRef.current;
    const ro = new ResizeObserver(() => {
      if (nav) root.style.setProperty("--navh", `${nav.getBoundingClientRect().bottom}px`);
    });
    if (nav) ro.observe(nav);
    return () => {
      gone = true;
      ro.disconnect();
      dispose?.();
    };
  }, []);

  return (
    <>
      <div ref={ref} className={`bk ${className}`} data-view="home">
        <div className="loading">
          <span>Opening the room</span>
        </div>
      </div>
      <div className="book-nav">
        <div
          ref={navRef}
          className="mx-auto w-[calc(100%_-_3rem)] max-w-6xl pt-8 sm:w-[calc(100%_-_5rem)] lg:w-[calc(100%_-_6rem)]"
        >
          <SiteNav />
        </div>
      </div>
    </>
  );
}
