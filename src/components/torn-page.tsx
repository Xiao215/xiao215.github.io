"use client";

import { useState } from "react";
import { PeekingPaimon } from "@/components/figures";

/**
 * The 404's page, torn out of the book. Paimon peeks up through the hole,
 * puzzled, and comes up further when you point at it; tap her and she
 * cheers up and says her line, and stays up until you tap again.
 */
export function TornPage() {
  const [talking, setTalking] = useState(false);

  return (
    <div className={`nf-paper${talking ? " talking" : ""}`}>
      <p className="nf-paper-kicker">Xiao&apos;s Tea Pot · page 404</p>
      <button
        type="button"
        className="nf-hole"
        aria-pressed={talking}
        aria-label="Tap Paimon"
        onClick={() => setTalking((t) => !t)}
      >
        <svg viewBox="0 0 200 150" className="nf-hole-edge" aria-hidden="true">
          <path d="M18 70 L30 38 L52 30 L64 14 L92 20 L110 8 L134 22 L160 18 L172 40 L188 52 L182 80 L194 102 L172 120 L150 136 L122 128 L98 142 L72 130 L46 136 L30 112 L10 98 Z" />
        </svg>
        <span className="nf-hole-sky" aria-hidden="true">
          <span className="nf-peek">
            <PeekingPaimon talking={talking} />
          </span>
        </span>
      </button>
      <p key={String(talking)} className="nf-paper-note" aria-live="polite">
        {talking ? (
          <>
            <b>Paimon:</b> How about we explore the area ahead of us later?
          </>
        ) : (
          <>Someone tore this page out. Paimon says it wasn&apos;t her.</>
        )}
      </p>
    </div>
  );
}
