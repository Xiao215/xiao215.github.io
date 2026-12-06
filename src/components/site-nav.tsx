"use client";

import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { Waypoint } from "./waypoint";

const navLinks = [
  { label: "Home", href: "/" },
  { label: "Resume", href: "/resume" },
  { label: "Travel", href: "/travel" },
  { label: "Book", href: "/book" },
];

export function SiteNav() {
  const pathname = usePathname();

  // A near-solid fill rather than a backdrop blur: blurring the live WebGL
  // backdrop and the page sliding under it made the bar flicker during fast
  // scrolls. The backdrop is dim enough that the two look the same.
  return (
    <nav className="sticky top-4 z-40 rounded-md border border-line/60 bg-surface-soft/90 px-4 py-3 text-sm shadow-[0_18px_60px_rgba(24,24,72,0.18)]">
      <div className="flex flex-col gap-7 sm:flex-row sm:items-center sm:justify-between">
        <Link
          href="/"
          className="group flex w-fit items-center gap-2 font-semibold text-foreground"
        >
          <Image
            src="/assets/logo/webicon.svg"
            alt=""
            width={22}
            height={22}
            className="size-5.5 transition duration-300 group-hover:rotate-12 group-hover:scale-110"
            priority
          />
          <span className="relative">
            Xiao&apos;s Tea Pot
            <span className="absolute -bottom-1 left-0 h-px w-full origin-left scale-x-0 bg-accent-strong transition-transform duration-300 group-hover:scale-x-100" />
          </span>
        </Link>

        <div className="-mx-2 flex flex-wrap items-center gap-x-0.5 gap-y-3 text-muted sm:mx-0 sm:gap-1">
          {navLinks.map((link) => {
            const active =
              link.href === "/"
                ? pathname === "/"
                : pathname.startsWith(link.href);

            return (
              <Link
                key={link.href}
                href={link.href}
                aria-current={active ? "page" : undefined}
                className={`group relative rounded px-2.5 py-2 transition sm:px-3 duration-300 ${
                  active
                    ? "text-foreground"
                    : "hover:-translate-y-0.5 hover:text-foreground"
                }`}
              >
                <span>{link.label}</span>
                {active ? (
                  // A teleport waypoint stands over the page you are on.
                  <Waypoint />
                ) : (
                  <span className="absolute inset-x-2.5 bottom-1 h-px sm:inset-x-3 origin-left scale-x-0 bg-accent-strong transition-transform duration-300 group-hover:scale-x-100" />
                )}
                <span
                  className={`absolute inset-0 -z-10 rounded bg-surface/0 transition duration-300 ${
                    active
                      ? "bg-surface/70"
                      : "group-hover:bg-surface/45"
                  }`}
                />
              </Link>
            );
          })}
        </div>
      </div>
    </nav>
  );
}
