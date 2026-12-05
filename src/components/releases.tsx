import { useLoaderData } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useFormat } from "../i18n";
import type { Span } from "../mods";
import { releaseTag } from "../release";
import type { Release } from "../releases";
import { anchorOf } from "./mods";

export function ReleaseFacts({ release }: { release: Release }) {
  const format = useFormat();
  const { phigrospp: latest } = useLoaderData({ from: "__root__" });
  const kind = !release.phigrospp
    ? ""
    : release.phigrospp === latest
      ? " status-latest"
      : " status-verified";
  return (
    <p className="mod-facts">
      <span className={`status${kind}`}>{releaseTag(release)}</span>
      <time dateTime={release.date}>
        {format.date(release.date, { dateStyle: "long", timeZone: "UTC" })}
      </time>
    </p>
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
    return () => removeEventListener("scroll", follow);
  }, [ids.join()]);
  return (
    <nav className="release-toc" aria-label={label}>
      <ul>
        {sections.map((spans, index) => (
          <li key={ids[index]}>
            <a href={`#${ids[index]}`} aria-current={index === read || undefined}>
              {spans.map((span) => span.text).join("")}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}
