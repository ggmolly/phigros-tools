import { Link } from "@tanstack/react-router";
import { type CSSProperties, Fragment, useEffect, useRef } from "react";
import { useFormat, useT } from "../i18n";
import { type Block, type Media, type Mod, modLink, SMALL, type Span } from "../mods";
import { DOCS, SITE } from "../seo";
import { Arrow } from "./arrow";
import { Lua } from "./code";
import { STAR } from "./favourites";
import { GameLink } from "./game-link";

const VERIFIED =
  "M3.85 8.62a4 4 0 0 1 4.78-4.77 4 4 0 0 1 6.74 0 4 4 0 0 1 4.78 4.78 4 4 0 0 1 0 6.74 4 4 0 0 1-4.77 4.78 4 4 0 0 1-6.75 0 4 4 0 0 1-4.78-4.77 4 4 0 0 1 0-6.76Zm12.15.38-5.5 5.5L8 12";

export function ModFacts({ mod, dated }: { mod: Mod; dated?: boolean }) {
  const t = useT();
  const format = useFormat();
  const mega = mod.size >= 1e6;
  return (
    <p className="mod-facts">
      <span>
        <svg
          className="mod-icon mod-verified"
          viewBox="0 0 24 24"
          role="img"
          aria-label={t.modsPage.verified}
        >
          <path d={VERIFIED} />
        </svg>
        {mod.author}
      </span>
      <span>{mod.version}</span>
      <span>
        {format.number(mod.size / (mega ? 1e6 : 1e3), {
          style: "unit",
          unit: mega ? "megabyte" : "kilobyte",
          maximumFractionDigits: 1,
        })}
      </span>
      <span>
        <svg className="mod-icon" viewBox="0 0 24 24" aria-hidden="true">
          <path d={STAR} />
        </svg>
        {format.number(mod.stars)}
      </span>
      {dated && (
        <time dateTime={mod.updated}>
          {t.modsPage.updated(format.date(mod.updated, { dateStyle: "medium" }))}
        </time>
      )}
      {dated && mod.needs && <span>{t.modsPage.needs(mod.needs)}</span>}
    </p>
  );
}

export function ModLinks({ mod }: { mod: Mod }) {
  const t = useT();
  return (
    <footer>
      <GameLink className="btn" href={modLink(mod.repo)} page={`/mods/${mod.repo}`}>
        {t.modsPage.open} <Arrow />
      </GameLink>
      <a
        className="text-link"
        href={`https://github.com/${mod.repo}`}
        target="_blank"
        rel="noopener noreferrer"
      >
        {t.pppPage.source}
      </a>
    </footer>
  );
}

// a clip plays only while on screen, and never with reduced motion (it keeps its first frame)
export function ModMedia({
  poster,
  small,
  clip,
  width,
  height,
  slanted,
  eager,
  folder = "/catalog/",
}: {
  poster: string;
  small?: string;
  clip?: string;
  width: number;
  height: number;
  slanted?: boolean;
  eager?: boolean;
  folder?: string;
}) {
  const video = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const element = video.current;
    if (!element || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const seen = new IntersectionObserver(([entry]) => {
      if (entry?.isIntersecting)
        void element.play().catch(() => undefined); // refused while the tab is in the background
      else element.pause();
    });
    seen.observe(element);
    return () => seen.disconnect();
  }, []);
  const shared = {
    className: slanted ? "mod-media slanted" : "mod-media",
    width,
    height,
    // fixed shape whatever the file's own, and the slant as a share of the width
    style: {
      aspectRatio: `${width} / ${height}`,
      "--lean": `${(height / width) * 25}%`,
      "--wide": width / height,
    } as CSSProperties,
  };
  return clip ? (
    <video
      ref={video}
      {...shared}
      src={folder + clip}
      poster={folder + poster}
      muted
      loop
      playsInline
      preload="none"
    />
  ) : (
    <img
      {...shared}
      src={folder + poster}
      // a lazy image is measured before the browser picks a source, else it uses the screen width
      srcSet={small && `${folder + small} ${SMALL}w, ${folder + poster} ${width}w`}
      sizes={small && (eager ? "100vw" : "auto, 100vw")}
      alt=""
      loading={eager ? undefined : "lazy"}
      fetchPriority={eager ? "high" : undefined}
    />
  );
}

function Spans({ spans }: { spans: Span[] }) {
  return spans.map((span, index) => {
    let node: React.ReactNode = span.text;
    if (span.code) node = <code>{node}</code>;
    if (span.italic) node = <em>{node}</em>;
    if (span.bold) node = <strong>{node}</strong>;
    // an install link for a mod opens its page here
    const repo = span.link && /^phigrospp:\/\/install\/([^/]+)\/([^/]+)$/.exec(span.link);
    if (repo)
      node = (
        <Link
          className="text-link"
          to="/mods/$owner/$name"
          params={{ owner: repo[1]!, name: repo[2]! }}
        >
          {node}
        </Link>
      );
    // docs links go to the docs host, wherever they are read (router.tsx)
    else if (span.link?.startsWith(`${DOCS}/`)) {
      const [path, hash] = span.link.slice(DOCS.length + 1).split("#");
      node = (
        <Link className="text-link" to="/docs/$" params={{ _splat: path }} hash={hash}>
          {node}
        </Link>
      );
    } else if (span.link?.startsWith(`${SITE}/`))
      node = (
        <a className="text-link" href={span.link.slice(SITE.length)}>
          {node}
        </a>
      );
    else if (span.link?.startsWith("http"))
      node = (
        <a
          className="text-link"
          href={span.link}
          target="_blank"
          rel="noopener noreferrer nofollow ugc"
        >
          {node}
        </a>
      );
    // biome-ignore lint/suspicious/noArrayIndexKey: the spans never reorder.
    return <Fragment key={index}>{node}</Fragment>;
  });
}

const HEADINGS = ["h2", "h2", "h2", "h3"] as const;

export const anchorOf = (spans: Span[]) =>
  spans
    .map((span) => span.text)
    .join("")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-|-$/g, "");

// blocks come from server/readme.ts, the title and what the page shows above (`shown`) are skipped
export function Readme({
  blocks,
  shown,
  folder,
}: {
  blocks: Block[];
  shown?: Media;
  folder?: string;
}) {
  return (
    <div className="readme">
      {blocks.map((block, index) => {
        const key = index; // blocks never reorder
        if (block.kind === "heading") {
          if (index === 0 && block.level === 1) return null;
          const Heading = HEADINGS[block.level]!;
          return (
            <Heading key={key} id={anchorOf(block.spans)} tabIndex={-1}>
              <Spans spans={block.spans} />
            </Heading>
          );
        }
        if (block.kind === "text")
          return (
            <p key={key}>
              <Spans spans={block.spans} />
            </p>
          );
        if (block.kind === "item")
          return (
            <p
              key={key}
              className="readme-item"
              style={{ "--depth": block.depth } as CSSProperties}
            >
              <span aria-hidden="true">{block.mark}</span>
              <span>
                <Spans spans={block.spans} />
              </span>
            </p>
          );
        if (block.kind === "quote")
          return (
            <blockquote key={key}>
              <Spans spans={block.spans} />
            </blockquote>
          );
        if (block.kind === "code")
          return (
            <pre key={key}>{block.lang === "lua" ? <Lua code={block.text} /> : block.text}</pre>
          );
        if (block.kind === "rule") return <hr key={key} />;
        if (block.kind === "table")
          return (
            <div key={key} className="readme-table">
              <table>
                <thead>
                  <tr>
                    {block.rows[0]!.map((cell, column) => (
                      // biome-ignore lint/suspicious/noArrayIndexKey: the cells never reorder.
                      <th key={column}>
                        <Spans spans={cell} />
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {block.rows.slice(1).map((row, line) => (
                    // biome-ignore lint/suspicious/noArrayIndexKey: the rows never reorder.
                    <tr key={line}>
                      {row.map((cell, column) => (
                        // biome-ignore lint/suspicious/noArrayIndexKey: the cells never reorder.
                        <td key={column}>
                          <Spans spans={cell} />
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          );
        if (block.poster === shown?.poster) return null;
        return <ModMedia key={key} {...block} folder={folder} />;
      })}
    </div>
  );
}
