import {
  ArrowRight,
  ButtonLink,
  Cover,
  cx,
  DocumentCode,
  DocumentLink,
  DocumentList,
  DocumentPre,
  DocumentQuote,
  DocumentText,
  HeaderTitle,
  Icon,
  LongTable,
  Star,
  TableCell,
  TableHeader,
  TableRow,
} from "judgeline";
import { type ComponentProps, Fragment, type ReactNode, useEffect, useRef } from "react";
import { useFormat, useT } from "../i18n";
import { type Block, type Media, type Mod, modLink, SMALL, type Span } from "../mods";
import { DOCS, SITE } from "../seo";
import { Lua } from "./code";
import { GameLink } from "./game-link";
import { ToText } from "./links";
import { Scroll } from "./primitives";

const VERIFIED =
  "M3.85 8.62a4 4 0 0 1 4.78-4.77 4 4 0 0 1 6.74 0 4 4 0 0 1 4.78 4.78 4 4 0 0 1 0 6.74 4 4 0 0 1-4.77 4.78 4 4 0 0 1-6.75 0 4 4 0 0 1-4.78-4.77 4 4 0 0 1 0-6.76Zm12.15.38-5.5 5.5L8 12";

/** What's said of something in a few words, side by side. */
export function Facts({ className, ...props }: ComponentProps<"p">) {
  return (
    <p
      {...props}
      className={cx("flex flex-wrap items-center gap-x-4.5 gap-y-1 text-dim", className)}
    />
  );
}

export function ModFacts({ mod, dated }: { mod: Mod; dated?: boolean }) {
  const t = useT();
  const format = useFormat();
  const mega = mod.size >= 1e6;
  return (
    <Facts>
      <span className="inline-flex items-center gap-1.5">
        <Icon
          className="size-4.5 text-glow"
          strokeWidth={2}
          role="img"
          aria-hidden={false}
          aria-label={t.modsPage.verified}
        >
          <path d={VERIFIED} />
        </Icon>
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
      <span className="inline-flex items-center gap-1.5">
        <Star className="size-4.5" />
        {format.number(mod.stars)}
      </span>
      {dated && (
        <time dateTime={mod.updated}>
          {t.modsPage.updated(format.date(mod.updated, { dateStyle: "medium" }))}
        </time>
      )}
      {dated && mod.needs && <span>{t.modsPage.needs(mod.needs)}</span>}
    </Facts>
  );
}

export function ModLinks({ mod }: { mod: Mod }) {
  const t = useT();
  return (
    <div className="relative z-1 mt-2 flex flex-wrap items-center gap-x-5 gap-y-2 ps-1">
      <GameLink as={ButtonLink} href={modLink(mod.repo)} page={`/mods/${mod.repo}`}>
        {t.modsPage.open}
        <ArrowRight className="size-5" />
      </GameLink>
      <DocumentLink
        className="py-2 text-white hover:text-glow"
        href={`https://github.com/${mod.repo}`}
        target="_blank"
        rel="noopener noreferrer"
      >
        {t.pppPage.source}
      </DocumentLink>
    </div>
  );
}

/** A column beside a longer one: it follows the reader down and scrolls by itself. */
export const FOLLOWING =
  "scroll-thin min-w-0 lg:sticky lg:top-[calc(var(--topbar)+1rem)] lg:max-h-[calc(100dvh-var(--topbar)-2rem)] lg:overflow-y-auto lg:overscroll-contain";

/** A text beside what leads to it, which follows the reader down once both fit. */
export function Reading({
  side,
  className,
  children,
}: {
  side: ReactNode;
  /** of the side */
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className="grid items-start gap-4.5 lg:grid-cols-[26rem_minmax(0,1fr)]">
      <div data-column className={cx(FOLLOWING, className)}>
        {side}
      </div>
      {children}
    </div>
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
    width,
    height,
    // fixed shape whatever the file's own, with a width of its own, as sizes="auto" needs one, no taller than 30rem
    ...(!slanted && {
      className: "h-auto w-full bg-black/45 object-cover",
      style: { aspectRatio: width / height, maxWidth: `min(100%, ${(30 * width) / height}rem)` },
    }),
  };
  const media = clip ? (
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
  if (!slanted) return media;
  // a Cover widens what it holds by a quarter of its height and leans out of its box: a box that much narrower crops
  // nothing and stays within its parent
  const lean = (height / width) * 25;
  return (
    <Cover
      className="bg-black/45"
      style={{
        width: `${100 - lean}%`,
        marginInline: `${lean / 2}%`,
        aspectRatio: width / height - 0.25,
      }}
    >
      {media}
    </Cover>
  );
}

function Spans({ spans }: { spans: Span[] }) {
  return spans.map((span, index) => {
    let node: ReactNode = span.text;
    if (span.code)
      node = (
        <DocumentCode className="wrap-break-word bg-black/35 box-decoration-clone px-1 py-px font-mono text-[0.875em]">
          {node}
        </DocumentCode>
      );
    if (span.italic) node = <em>{node}</em>;
    if (span.bold) node = <strong className="font-semibold">{node}</strong>;
    // an install link for a mod opens its page here
    const repo = span.link && /^phigrospp:\/\/install\/([^/]+)\/([^/]+)$/.exec(span.link);
    if (repo)
      node = (
        <ToText to="/mods/$owner/$name" params={{ owner: repo[1]!, name: repo[2]! }}>
          {node}
        </ToText>
      );
    // docs links go to the docs host, wherever they are read (router.tsx)
    else if (span.link?.startsWith(`${DOCS}/`)) {
      const [path, hash] = span.link.slice(DOCS.length + 1).split("#");
      node = (
        <ToText to="/docs/$" params={{ _splat: path }} hash={hash}>
          {node}
        </ToText>
      );
    } else if (span.link?.startsWith(`${SITE}/`))
      node = <DocumentLink href={span.link.slice(SITE.length)}>{node}</DocumentLink>;
    else if (span.link?.startsWith("http"))
      node = (
        <DocumentLink href={span.link} target="_blank" rel="noopener noreferrer nofollow ugc">
          {node}
        </DocumentLink>
      );
    // biome-ignore lint/suspicious/noArrayIndexKey: the spans never reorder.
    return <Fragment key={index}>{node}</Fragment>;
  });
}

const LEVELS = [2, 2, 2, 3] as const;

const textOf = (spans: Span[]) => spans.map((span) => span.text).join("");

export const anchorOf = (spans: Span[]) =>
  textOf(spans)
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-|-$/g, "");

// a jump to a heading stops under the top bar, which stays over the page
const HEADING = "scroll-mt-[calc(var(--topbar)+1rem)] first:mt-0";
const HEADINGS = {
  2: "mt-5 border-line border-b pb-1.5 text-2xl",
  3: "mt-3 text-xl",
};
// a function of an API stands out from what's said of it
const SIGNATURE = "plate plate-fill wrap-anywhere mx-1.5 mt-6 px-4 py-2 text-lg [&_code]:bg-clear";

type Item = Extract<Block, { kind: "item" }>;

// items in a row are one list
function grouped(blocks: Block[]) {
  const groups: (Exclude<Block, Item> | Item[])[] = [];
  for (const block of blocks) {
    const last = groups.at(-1);
    if (block.kind !== "item") groups.push(block);
    else if (Array.isArray(last)) last.push(block);
    else groups.push([block]);
  }
  return groups;
}

const TEXT = "max-w-208";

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
    <div className="grid grid-cols-[minmax(0,1fr)] gap-3.5">
      {grouped(blocks).map((block, index) => {
        const key = index; // blocks never reorder
        if (Array.isArray(block))
          return (
            <DocumentList key={key} className={cx("grid gap-2 ps-5 marker:text-dim", TEXT)}>
              {block.map(({ mark, depth, spans }, at) => (
                <li
                  // biome-ignore lint/suspicious/noArrayIndexKey: the items never reorder.
                  key={at}
                  style={{
                    marginInlineStart: `${depth * 1.5}rem`,
                    listStyleType: mark === "•" ? undefined : `"${mark} "`,
                  }}
                >
                  <Spans spans={spans} />
                </li>
              ))}
            </DocumentList>
          );
        if (block.kind === "heading") {
          if (index === 0 && block.level === 1) return null;
          const level = LEVELS[block.level]!;
          const signature = level === 3 && block.spans.every((span) => span.code);
          return (
            <HeaderTitle
              key={key}
              level={level}
              id={anchorOf(block.spans)}
              tabIndex={-1}
              className={cx(HEADING, signature ? SIGNATURE : HEADINGS[level])}
            >
              <Spans spans={block.spans} />
            </HeaderTitle>
          );
        }
        if (block.kind === "text")
          return (
            <DocumentText key={key} className={TEXT}>
              <Spans spans={block.spans} />
            </DocumentText>
          );
        if (block.kind === "quote")
          return (
            <DocumentQuote key={key} className={TEXT}>
              <p>
                <Spans spans={block.spans} />
              </p>
            </DocumentQuote>
          );
        if (block.kind === "code")
          return (
            <DocumentPre
              key={key}
              // a plate leans out by its height, which code has a lot of
              className="plate-glass py-3 [tab-size:2] before:transform-none [&>code]:font-mono [&>code]:has-[>span]:text-white"
            >
              {block.lang === "lua" ? <Lua code={block.text} /> : block.text}
            </DocumentPre>
          );
        if (block.kind === "rule") return <hr key={key} className="border-line" />;
        if (block.kind === "table")
          return (
            <Scroll key={key} aria-label={block.rows[0]!.map(textOf).join(", ")}>
              <LongTable>
                <thead>
                  <TableRow>
                    {block.rows[0]!.map((cell, column) => (
                      // biome-ignore lint/suspicious/noArrayIndexKey: the cells never reorder.
                      <TableHeader key={column}>
                        <Spans spans={cell} />
                      </TableHeader>
                    ))}
                  </TableRow>
                </thead>
                <tbody>
                  {block.rows.slice(1).map((row, line) => (
                    // biome-ignore lint/suspicious/noArrayIndexKey: the rows never reorder.
                    <TableRow key={line}>
                      {row.map((cell, column) => (
                        <TableCell
                          // biome-ignore lint/suspicious/noArrayIndexKey: the cells never reorder.
                          key={column}
                          // the first column is a name or two: as narrow as they are
                          className="min-w-44 py-2 align-top first:w-px first:min-w-28 sm:min-w-60 sm:first:min-w-0 sm:first:whitespace-nowrap"
                        >
                          <Spans spans={cell} />
                        </TableCell>
                      ))}
                    </TableRow>
                  ))}
                </tbody>
              </LongTable>
            </Scroll>
          );
        if (block.poster === shown?.poster) return null;
        return <ModMedia key={key} {...block} folder={folder} />;
      })}
    </div>
  );
}
