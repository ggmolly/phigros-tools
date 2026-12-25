import { Link, useNavigate } from "@tanstack/react-router";
import { type ReactNode, useEffect } from "react";
import {
  type CatalogSong,
  type CustomSong,
  chapterSlug,
  customBadge,
  customParams,
  isCustom,
  songCover,
  songKey,
} from "../catalog";
import { useT } from "../i18n";
import { LEVELS } from "../modules";
import { Arrow } from "./arrow";
import { Difficulty, EMPTY, Group, Scroll, TableHead } from "./primitives";

type Song = CatalogSong | CustomSong;

export function SongTable({
  songs,
  caption,
  chapters = true,
}: {
  songs: Song[];
  caption: string;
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
    <Scroll label={t.charts.scrollable}>
      <table className="songs-table">
        <caption className="sr-only">{caption}</caption>
        <TableHead names={columns} />
        <tbody>
          {songs.map((song) => {
            const custom = isCustom(song);
            return (
              <tr key={songKey(song)}>
                <td>
                  <img
                    className="song-thumb"
                    src={songCover(song, "thumb")}
                    width={48}
                    height={27}
                    loading="lazy"
                    decoding="async"
                    alt=""
                  />
                </td>
                <td className="songs-song">
                  <div className="record-song">
                    <SongLink song={song} className="record-title record-pick arrow-link">
                      <span className="record-name">{song.title}</span>
                      <Arrow />
                    </SongLink>
                    <Link
                      to="/charts"
                      search={{ q: song.artist }}
                      className="record-artist artist-link"
                      title={t.charts.songsBy(song.artist)}
                    >
                      {song.artist}
                    </Link>
                  </div>
                </td>
                {chapters && (
                  <td className="meta songs-chapter">
                    <SongChapter song={song} className="chapter-link" />
                  </td>
                )}
                {LEVELS.map((level, index) => (
                  <td key={level} className="num">
                    {song.constants[index] != null ? (
                      <>
                        <Difficulty level={level} />{" "}
                        {custom ? song.constants[index] : song.constants[index]!.toFixed(1)}
                      </>
                    ) : (
                      EMPTY
                    )}
                  </td>
                ))}
                {sp && (
                  <td className="num">
                    {custom && song.sp ? (
                      <>
                        <Difficulty level="SP" /> ?
                      </>
                    ) : (
                      EMPTY
                    )}
                  </td>
                )}
              </tr>
            );
          })}
          {songs.length === 0 && (
            <tr>
              <td colSpan={columns.length} className="meta empty-row">
                {t.charts.empty}
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </Scroll>
  );
}

export function ChapterLink({ chapter, className }: { chapter: string; className?: string }) {
  return (
    <Link
      to="/charts/chapters/$chapter"
      params={{ chapter: chapterSlug(chapter) }}
      className={className}
    >
      {chapter}
    </Link>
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
      <Link to="/charts/chapters/$chapter" params={{ chapter: chapterSlug(song.chapter) }}>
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
      <ChapterLink chapter={song.chapter} className={className} />
    </>
  );
}

// the page of a song, the game's or a custom chapter's
export function SongLink({
  song,
  className,
  children,
}: {
  song: Song;
  className?: string;
  children: ReactNode;
}) {
  return isCustom(song) ? (
    <Link to="/charts/custom/$chapter/$song" params={customParams(song)} className={className}>
      {children}
    </Link>
  ) : (
    <Link to="/charts/$id" params={{ id: song.id }} className={className}>
      {children}
    </Link>
  );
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
    <Group label={t.charts.view} className="seg view-toggle">
      {[false, true].map((option) => (
        <button
          key={String(option)}
          type="button"
          className="seg-option"
          aria-pressed={gallery === option}
          onClick={() => onChange(option)}
        >
          {option ? t.charts.gallery : t.charts.list}
        </button>
      ))}
    </Group>
  );
}

// a song's cover, its title and charters over it on hover
export function GalleryCard({ song }: { song: Song }) {
  return (
    <SongLink song={song} className="gallery-card">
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
      <GalleryInfo song={song} />
    </SongLink>
  );
}

function GalleryInfo({ song }: { song: Song }) {
  const t = useT();
  const custom = isCustom(song);
  return (
    <span className="gallery-info">
      <span className="gallery-title">{song.title}</span>
      <span className="gallery-line">{song.artist}</span>
      {song.illustrator && (
        <span className="gallery-line">{t.charts.illustration(song.illustrator)}</span>
      )}
      {custom && (
        <span className="gallery-line">
          <Difficulty level={customBadge(song)} />
          {customBadge(song) === "Custom" && ` ${song.chapter}`}
        </span>
      )}
      {LEVELS.map(
        (level, index) =>
          song.charters[index] && (
            <span key={level} className="gallery-line">
              <Difficulty level={level} /> {song.charters[index]}
            </span>
          ),
      )}
      {custom && song.sp && (
        <span className="gallery-line">
          <Difficulty level="SP" /> {song.sp}
        </span>
      )}
    </span>
  );
}

// up to `limit` songs of `songs` matching, starting after `song` so neighbouring pages link to different songs
export function related(song: Song, songs: Song[], match: (other: Song) => boolean, limit = 8) {
  const start = songs.indexOf(song);
  return [...songs.slice(start + 1), ...songs.slice(0, start)].filter(match).slice(0, limit);
}

export function SongLinks({ heading, songs }: { heading: string; songs: Song[] }) {
  if (!songs.length) return null;
  return (
    <section className="panel song-links">
      <div className="panel-head">
        <h2 className="panel-title">{heading}</h2>
      </div>
      <ul>
        {songs.map((other) => (
          <li key={songKey(other)}>
            <SongLink song={other}>
              <span className="record-title">{other.title}</span>
              <span className="record-artist">{other.artist}</span>
            </SongLink>
          </li>
        ))}
      </ul>
    </section>
  );
}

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
      void (isCustom(step)
        ? navigate({ to: "/charts/custom/$chapter/$song", params: customParams(step) })
        : navigate({ to: "/charts/$id", params: { id: step.id } }));
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [navigate, previous, next]);
  return (
    <nav className="song-pager" aria-label={t.song.adjacent}>
      <SongLink song={previous} className="arrow-row import-option song-pager-prev">
        <span className="arrow-chip">
          <Arrow />
        </span>
        <span>
          <span className="import-description">{t.song.previous}</span>
          <strong>{previous.title}</strong>
        </span>
      </SongLink>
      <SongLink song={next} className="arrow-row import-option song-pager-next">
        <span>
          <span className="import-description">{t.song.next}</span>
          <strong>{next.title}</strong>
        </span>
        <span className="arrow-chip">
          <Arrow />
        </span>
      </SongLink>
    </nav>
  );
}
