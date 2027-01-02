import { useLoaderData } from "@tanstack/react-router";
import { Plate } from "judgeline";
import { useEffect, useState } from "react";
import { useFormat } from "../i18n";
import type { Span } from "../mods";
import { releaseTag } from "../release";
import type { Release } from "../releases";
import { anchorOf, Facts } from "./mods";

export function ReleaseFacts({ release }: { release: Release }) {
  const format = useFormat();
  const { phigrospp: latest } = useLoaderData({ from: "__root__" });
  const kind = !release.phigrospp
    ? "plate-line"
    : release.phigrospp === latest
      ? "plate-gold text-ink"
      : "plate-glow text-ink";
  return (
    <Facts>
      <Plate className={`mx-1 ${kind}`}>{releaseTag(release)}</Plate>
      <time dateTime={release.date}>
        {format.date(release.date, { dateStyle: "long", timeZone: "UTC" })}
      </time>
    </Facts>
  );
}

const READ = 0.4; // share of the window height a heading must pass to become the current section

// the current section is the last heading past `READ`, or the last one at the page end
// since a short last section never scrolls up that far
export function ReleaseContents({ sections, label }: { sections: Span[][]; label: string }) {
  const ids = sections.map(anchorOf);
  const [read, setRead] = useState(-1);
  // biome-ignore lint/correctness/useExhaustiveDependencies: the ids only change with the note
  useEffect(() => {
    const follow = () => {
      const end = scrollY > 0 && innerHeight + scrollY >= document.documentElement.scrollHeight - 2;
      const passed = ids.findLastIndex(
        (id) => document.getElementById(id)!.getBoundingClientRect().top <= innerHeight * READ,
      );
      setRead(end ? ids.length - 1 : passed);
    };
    follow();
    addEventListener("scroll", follow, { passive: true });
    document.documentElement.classList.add("scroll-smooth");
    return () => {
      removeEventListener("scroll", follow);
      document.documentElement.classList.remove("scroll-smooth");
    };
  }, [ids.join()]);
  return (
    <nav aria-label={label}>
      <ul className="grid border-line border-s">
        {sections.map((spans, index) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: the sections never reorder, and two can have one name.
          <li key={index}>
            <a
              href={`#${ids[index]}`}
              aria-current={index === read || undefined}
              className="-ms-px block truncate border-transparent border-s-2 py-1 ps-3.5 text-dim transition-colors hover:text-glow current:border-glow current:text-white pointer-coarse:py-2"
            >
              {spans.map((span) => span.text).join("")}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}
