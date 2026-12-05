"use client";

import { useState } from "react";
import { work } from "@/lib/site-data";

export function ExperienceList() {
  const [expanded, setExpanded] = useState(false);
  const visibleWork = expanded ? work : work.slice(0, 3);

  return (
    <div>
      <ol className="hm-timeline">
        {visibleWork.map((item) => {
          const current = item.date.endsWith("Now");

          return (
            <li key={`${item.organization}-${item.role}-${item.date}`}>
              <span className={`hm-node ${current ? "on" : ""}`} />
              <div>
                <h3>{item.organization}</h3>
                <p>{item.role}</p>
              </div>
              <time className="tp-pill">{item.date}</time>
            </li>
          );
        })}
      </ol>

      <button
        type="button"
        onClick={() => setExpanded((current) => !current)}
        className="tp-btn sm mt-5"
      >
        {expanded ? "Show fewer roles" : "Show all experience"}
      </button>
    </div>
  );
}
