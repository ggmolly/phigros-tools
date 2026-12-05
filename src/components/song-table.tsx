import { Link } from "@tanstack/react-router";
import { type CatalogSong, chapterSlug } from "../catalog";
import { gameFile } from "../game";
import { useT } from "../i18n";
import { LEVELS } from "../modules";
import { Arrow } from "./arrow";
import { Difficulty } from "./primitives";

/** Songs with their artist, chapter (unless the page is a chapter's) and each difficulty's constant. */
export function SongTable({
  songs,
  caption,
  chapters = true,
}: {
  songs: CatalogSong[];
  caption: string;
  chapters?: boolean;
}) {
  const t = useT();
  const columns = ["", t.charts.song, ...(chapters ? [t.charts.chapter] : []), ...LEVELS];
  return (
    // biome-ignore lint/a11y/noNoninteractiveTabindex: keyboard users need to focus this region to scroll it.
    <section className="table-scroll" tabIndex={0} aria-label={t.charts.scrollable}>
      <table>
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr>
            {columns.map((name) => (
              <th key={name} scope="col">
                {name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {songs.map((song) => (
            <tr key={song.id}>
              <td>
                <img
                  className="song-thumb"
                  src={gameFile(`/covers/${song.id}.thumb.avif`)}
                  width={48}
                  height={27}
                  loading="lazy"
                  decoding="async"
                  alt=""
                />
              </td>
              <td>
                <div className="record-song">
                  <Link
                    to="/charts/$id"
                    params={{ id: song.id }}
                    className="record-title record-pick arrow-link"
                  >
                    {song.title}
                    <Arrow />
                  </Link>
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
                <td className="meta">
                  <ChapterLink chapter={song.chapter} className="chapter-link" />
                </td>
              )}
              {LEVELS.map((level, index) => (
                <td key={level} className="num">
                  {song.constants[index] != null ? (
                    <>
                      <Difficulty level={level} /> {song.constants[index]!.toFixed(1)}
                    </>
                  ) : (
                    "-"
                  )}
                </td>
              ))}
            </tr>
          ))}
          {songs.length === 0 && (
            <tr>
              <td colSpan={columns.length} className="meta empty-row">
                {t.charts.empty}
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </section>
  );
}

/** A link to a chapter's page. */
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

/**
 * Songs as their covers, each showing its title, artist, illustrator and charters on hover, with `action` over its
 * corner. With `captions`, each one's title and artist also stay under it.
 */
export function SongGallery({
  songs,
  label,
  empty,
  captions,
  action,
}: {
  songs: CatalogSong[];
  label: string;
  empty?: string;
  captions?: boolean;
  action?: (song: CatalogSong) => React.ReactNode;
}) {
  const t = useT();
  return (
    <ul className="gallery" aria-label={label}>
      {songs.map((song) => (
        <li key={song.id}>
          <Link to="/charts/$id" params={{ id: song.id }} className="gallery-card">
            <img
              src={gameFile(`/covers/${song.id}.thumb.avif`)}
              srcSet={`${gameFile(`/covers/${song.id}.thumb.avif`)} 256w, ${gameFile(`/covers/${song.id}.avif`)} 1024w`}
              sizes="(max-width: 40em) 50vw, 15rem"
              width={256}
              height={135}
              loading="lazy"
              decoding="async"
              alt=""
            />
            <span className="gallery-info">
              <span className="gallery-title">{song.title}</span>
              <span className="gallery-line">{song.artist}</span>
              {song.illustrator && (
                <span className="gallery-line">{t.charts.illustration(song.illustrator)}</span>
              )}
              {LEVELS.map(
                (level, index) =>
                  song.charters[index] && (
                    <span key={level} className="gallery-line">
                      <Difficulty level={level} /> {song.charters[index]}
                    </span>
                  ),
              )}
            </span>
          </Link>
          {captions && (
            <span className="gallery-caption">
              <span className="record-title">{song.title}</span>
              <span className="record-artist">{song.artist}</span>
            </span>
          )}
          {action?.(song)}
        </li>
      ))}
      {empty && songs.length === 0 && <li className="meta empty-row">{empty}</li>}
    </ul>
  );
}
