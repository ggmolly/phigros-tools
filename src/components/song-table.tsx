import { Link, linkOptions, useNavigate } from "@tanstack/react-router";
import {
  ArrowLeft,
  ArrowPlate,
  ArrowRight,
  cx,
  Gallery,
  GalleryCaption,
  LongTable,
  Segment,
  Segments,
} from "judgeline";
import { type ComponentProps, type ReactNode, useEffect } from "react";
import {
  type CatalogSong,
  type CustomSong,
  catalogSongs,
  chapterSlug,
  customBadge,
  customParams,
  customSongs,
  isCustom,
  songCover,
  songKey,
} from "../catalog";
import { useT } from "../i18n";
import { LEVELS } from "../modules";
import { ToGallery } from "./links";
import { Difficulty, EMPTY, Scroll, Section, TableHead } from "./primitives";

type Song = CatalogSong | CustomSong;

/** The page of a song, the game's or a custom chapter's. */
export const songTarget = (song: CustomSong | Pick<CatalogSong, "id">) =>
  "folder" in song
    ? linkOptions({ to: "/charts/custom/$chapter/$song", params: customParams(song) })
    : linkOptions({ to: "/charts/$id", params: { id: song.id } });

export const chapterTarget = (chapter: string) =>
  linkOptions({ to: "/charts/chapters/$chapter", params: { chapter: chapterSlug(chapter) } });

/** A box a long table scrolls in, sized to the window where that isn't a phone's. */
export const TALL = "md:max-h-[calc(100svh-var(--topbar)-11rem)] md:min-h-80";
/** An artist's name that lists their songs, a chapter's that opens its page. */
export const QUIET_LINK = "underline-offset-3 hover:text-glow";

/** A song in a row: its title, which leads to its page, over its artist. `children` is beside the title. */
export function SongName({
  title,
  artist,
  children,
  hint,
  target,
}: {
  title: string;
  artist: ReactNode;
  children?: ReactNode;
  hint?: string;
  target: ReturnType<typeof songTarget>;
}) {
  return (
    <span className="grid max-w-80 grid-cols-1 md:min-w-56 justify-items-start py-1 leading-tight xl:max-w-128">
      <Link
        {...target}
        title={hint ?? title}
        className="leads flex max-w-full items-center gap-2 text-lg/6 hover:text-glow"
      >
        <span className="truncate">{title}</span>
        {children}
      </Link>
      <span className="max-w-full truncate text-dim text-sm">{artist}</span>
    </span>
  );
}

// a phone shows a song in two lines, its cover and title, then its levels
const FOLDED =
  "md:min-w-190 max-md:block max-md:[&_tbody]:grid max-md:[&_tbody]:gap-1.5 max-md:[&_td]:h-auto max-md:[&_td]:bg-clear max-md:[&_td]:p-0 max-md:[&_thead]:hidden max-md:[&_tr]:flex max-md:[&_tr]:flex-wrap max-md:[&_tr]:items-center max-md:[&_tr]:gap-x-1 max-md:[&_tr]:gap-y-1 max-md:[&_tr]:bg-fill max-md:[&_tr]:px-3 max-md:[&_tr]:py-2";

export function SongTable({
  songs,
  caption,
  chapters = true,
}: {
  songs: Song[];
  caption: string;
  /** the page lists one chapter's: no column for it, nor a box to scroll in */
  chapters?: boolean;
}) {
  const t = useT();
  const sp = songs.some((song) => isCustom(song) && song.sp);
  const columns = [
    "",
    t.charts.song,
    ...(chapters ? [t.charts.chapter] : []),
    ...LEVELS,
    ...(sp ? ["SP"] : []),
  ];
  return (
    <Scroll aria-label={t.charts.scrollable} className={chapters ? TALL : undefined}>
      <LongTable className={cx("whitespace-nowrap", FOLDED)}>
        <caption className="sr-only">{caption}</caption>
        <TableHead names={columns} />
        <tbody>
          {songs.map((song) => {
            const custom = isCustom(song);
            return (
              <tr key={songKey(song)}>
                <td className="max-md:me-2 md:w-0">
                  <img
                    className="block h-8 w-14 max-w-none object-cover"
                    src={songCover(song, "thumb")}
                    width={56}
                    height={32}
                    loading="lazy"
                    decoding="async"
                    alt=""
                  />
                </td>
                <td className="max-md:w-[calc(100%-4.25rem)]">
                  <SongName
                    target={songTarget(song)}
                    title={song.title}
                    artist={
                      <Link
                        to="/charts"
                        search={{ q: song.artist }}
                        className={QUIET_LINK}
                        title={t.charts.songsBy(song.artist)}
                      >
                        {song.artist}
                      </Link>
                    }
                  />
                </td>
                {chapters && (
                  <td className="text-dim max-md:hidden">
                    <SongChapter song={song} className={cx(QUIET_LINK, "underline")} />
                  </td>
                )}
                {LEVELS.map((level, index) => (
                  <LevelCell key={level} level={level}>
                    {custom ? song.constants[index] : song.constants[index]?.toFixed(1)}
                  </LevelCell>
                ))}
                {sp && <LevelCell level="SP">{custom && song.sp ? "?" : undefined}</LevelCell>}
              </tr>
            );
          })}
        </tbody>
      </LongTable>
    </Scroll>
  );
}

// how hard a level of a song is, a phone skips the ones it doesn't have
function LevelCell({ level, children }: { level: string; children?: ReactNode }) {
  if (children == null) return <td className="text-dim max-md:hidden">{EMPTY}</td>;
  return (
    <td>
      <Difficulty level={level} className="max-md:min-w-8.5 max-md:px-2 md:me-1" /> {children}
    </td>
  );
}

// a song's chapter, after the Custom plate for a custom one. an official custom chapter's plate names it, so it
// stands for the link
export function SongChapter({
  song,
  className,
}: {
  song: CatalogSong | CustomSong;
  className?: string;
}) {
  const badge = isCustom(song) ? customBadge(song) : undefined;
  if (badge && badge !== "Custom")
    return (
      <Link {...chapterTarget(song.chapter)}>
        <Difficulty level={badge} />
      </Link>
    );
  return (
    <>
      {badge && (
        <>
          <Difficulty level={badge} />{" "}
        </>
      )}
      <Link {...chapterTarget(song.chapter)} className={className}>
        {song.chapter}
      </Link>
    </>
  );
}

export function SongLink({
  song,
  ...props
}: { song: Song } & Pick<ComponentProps<"a">, "className" | "children">) {
  return <Link {...songTarget(song)} {...props} />;
}

export function ViewToggle({
  gallery,
  onChange,
}: {
  gallery: boolean;
  onChange: (gallery: boolean) => void;
}) {
  const t = useT();
  return (
    <Segments aria-label={t.charts.view}>
      {[false, true].map((option) => (
        <Segment
          key={String(option)}
          checked={gallery === option}
          onChange={() => onChange(option)}
        >
          {option ? t.charts.gallery : t.charts.list}
        </Segment>
      ))}
    </Segments>
  );
}

/** Songs by their covers, the first ones coming in one after another. */
export function SongGallery({ songs, ...props }: { songs: Song[] } & ComponentProps<"ul">) {
  return (
    <Gallery {...props} className="max-md:grid-cols-2 max-md:gap-2">
      {songs.map((song, index) => (
        <li key={songKey(song)} className={index < 24 ? "animate-rise stagger" : undefined}>
          <GalleryCard song={song} />
        </li>
      ))}
    </Gallery>
  );
}

const CoverImage = ({ song }: { song: Song }) => (
  <img
    src={songCover(song, "thumb")}
    srcSet={`${songCover(song, "thumb")} 256w, ${songCover(song, "full")} 1024w`}
    sizes="(max-width: 40em) 50vw, 15rem"
    width={256}
    height={135}
    loading="lazy"
    decoding="async"
    alt=""
  />
);

// a song's cover, its title and charters over it on hover
function GalleryCard({ song }: { song: Song }) {
  return (
    <ToGallery {...songTarget(song)} className="group aspect-256/135">
      <CoverImage song={song} />
      <GalleryInfo song={song} />
    </ToGallery>
  );
}

// touch has no hover: the title alone stays over a gradient
const INFO =
  "absolute inset-0 flex flex-col justify-end bg-glass px-3 py-2 text-dim text-sm/5 opacity-0 transition-opacity *:shrink-0 *:truncate group-hover:opacity-100 group-focus-visible:opacity-100 [@media(hover:none)]:bg-clear [@media(hover:none)]:bg-linear-to-b [@media(hover:none)]:from-40% [@media(hover:none)]:from-clear [@media(hover:none)]:to-black/80 [@media(hover:none)]:opacity-100 [@media(hover:none)]:*:not-first:hidden";
const SMALL = "me-1 min-h-4! min-w-8! px-2! text-[0.6875rem]!";

function GalleryInfo({ song }: { song: Song }) {
  const t = useT();
  const custom = isCustom(song);
  return (
    <span className={INFO}>
      <span className="text-base text-white">{song.title}</span>
      <span>{song.artist}</span>
      {song.illustrator && <span>{t.charts.illustration(song.illustrator)}</span>}
      {custom && (
        <span>
          <Difficulty level={customBadge(song)} className={SMALL} />
          {customBadge(song) === "Custom" && ` ${song.chapter}`}
        </span>
      )}
      {LEVELS.map(
        (level, index) =>
          song.charters[index] && (
            <span key={level}>
              <Difficulty level={level} className={SMALL} /> {song.charters[index]}
            </span>
          ),
      )}
      {custom && song.sp && (
        <span>
          <Difficulty level="SP" className={SMALL} /> {song.sp}
        </span>
      )}
    </span>
  );
}

// up to `limit` songs of `songs` matching, starting after `song` so neighboring pages link to different songs
export function related(song: Song, songs: Song[], match: (other: Song) => boolean, limit = 8) {
  const start = songs.indexOf(song);
  return [...songs.slice(start + 1), ...songs.slice(0, start)].filter(match).slice(0, limit);
}

const COVER_LINK = "aspect-256/135 brightness-85 transition-[filter] hover:brightness-110";

const hardest = (song: Song) => Math.max(...song.constants.map((constant) => constant ?? 0));

// a chapter has no picture of its own: the song of its hardest chart stands for it
const faceOf = (chapter: string) =>
  [...catalogSongs, ...customSongs]
    .filter((song) => song.chapter === chapter)
    .reduce((face, song) => (hardest(song) > hardest(face) ? song : face));

export function ChapterLinks({ heading, chapters }: { heading: string; chapters: string[] }) {
  return (
    <Section title={heading}>
      <Gallery className="max-md:grid-cols-2 max-md:gap-2">
        {chapters.map((chapter) => (
          <li key={chapter}>
            <ToGallery {...chapterTarget(chapter)} className={COVER_LINK}>
              <CoverImage song={faceOf(chapter)} />
              <GalleryCaption className="max-md:text-sm">{chapter}</GalleryCaption>
            </ToGallery>
          </li>
        ))}
      </Gallery>
    </Section>
  );
}

export function SongLinks({ heading, songs }: { heading: string; songs: Song[] }) {
  if (!songs.length) return null;
  return (
    <Section title={heading}>
      <Gallery className="grid-cols-[repeat(auto-fill,minmax(9.5rem,1fr))] gap-2">
        {songs.map((song) => (
          <li key={songKey(song)}>
            <ToGallery {...songTarget(song)} className={COVER_LINK}>
              <CoverImage song={song} />
              <GalleryCaption className="px-2.5 pb-1.5 text-sm">
                <span>{song.title}</span>
                <span className="text-dim text-xs">{song.artist}</span>
              </GalleryCaption>
            </ToGallery>
          </li>
        ))}
      </Gallery>
    </Section>
  );
}

// one line per title, so a long neighbor never changes the pager's height
const NEIGHBOR = "group flex min-h-11 min-w-0 items-center gap-3 px-1 hover:text-glow sm:gap-4";
const NEIGHBOR_ARROW = "h-8.5 w-12 group-hover:before:shadow-glow sm:w-14";

// the songs around `song` in `songs`, which ← and → step through too unless a field or a modified shortcut wants the key
export function SongPager({ song, songs }: { song: Song; songs: Song[] }) {
  const t = useT();
  const navigate = useNavigate();
  const index = songs.indexOf(song);
  const previous = songs[(index - 1 + songs.length) % songs.length]!;
  const next = songs[(index + 1) % songs.length]!;
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      const step = { ArrowLeft: previous, ArrowRight: next }[event.key];
      const target = event.target as HTMLElement;
      if (
        !step ||
        event.defaultPrevented ||
        event.altKey ||
        event.ctrlKey ||
        event.metaKey ||
        event.shiftKey
      )
        return;
      if (target.closest("input, textarea, select, [contenteditable], dialog[open]")) return;
      event.preventDefault();
      void navigate(songTarget(step));
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [navigate, previous, next]);
  return (
    <nav className="grid grid-cols-2 gap-4" aria-label={t.song.adjacent}>
      <SongLink song={previous} className={NEIGHBOR}>
        <ArrowPlate className={NEIGHBOR_ARROW}>
          <ArrowLeft />
        </ArrowPlate>
        <span className="grid leading-tight *:truncate">
          <span className="text-dim text-sm">{t.song.previous}</span>
          <span className="sm:text-lg">{previous.title}</span>
        </span>
      </SongLink>
      <SongLink song={next} className={cx(NEIGHBOR, "justify-end text-end")}>
        <span className="grid leading-tight *:truncate">
          <span className="text-dim text-sm">{t.song.next}</span>
          <span className="sm:text-lg">{next.title}</span>
        </span>
        <ArrowPlate className={NEIGHBOR_ARROW}>
          <ArrowRight />
        </ArrowPlate>
      </SongLink>
    </nav>
  );
}
