import type { ReactNode } from "react";

// The top of an inner page, in the home page's dress: diamond eyebrow, serif
// title, a line under it, then the book's ornate rule.
export function PageHeader({
  eyebrow,
  title,
  lede,
  aside,
}: {
  eyebrow: string;
  title: string;
  lede?: string;
  aside?: ReactNode;
}) {
  return (
    <header className="mb-6">
      <div
        className={`relative flex items-end justify-between gap-6${aside ? " md:pr-40" : ""}`}
      >
        <div className="min-w-0">
          <p className="tp-eyebrow">
            <i aria-hidden="true" />
            {eyebrow}
          </p>
          <h1 className="tp-title">{title}</h1>
          {lede && <p className="tp-lede">{lede}</p>}
        </div>
        {aside}
      </div>
      <div className="mt-8">
        <i className="tp-rule" aria-hidden="true" />
      </div>
    </header>
  );
}
