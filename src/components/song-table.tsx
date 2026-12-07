import { Link } from "@tanstack/react-router";
import { type CatalogSong, type CustomSong, chapterSlug, customParams, isCustom } from "../catalog";
import { gameFile } from "../game";
import { useT } from "../i18n";
import { LEVELS } from "../modules";
import { Arrow } from "./arrow";
import { Difficulty, EMPTY, Scroll, TableHead } from "./primitives";

export function SongTable({
  songs,
  caption,
  chapters = true,
}: {
  songs: (CatalogSong | CustomSong)[];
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
      <table>
        <caption className="sr-only">{caption}</caption>
        <TableHead names={columns} />
        <tbody>
          {songs.map((song) => {
            const custom = isCustom(song);
            return (
              <tr key={custom ? song.thumb : song.id}>
                <td>
                  <img
                    className="song-thumb"
                    src={custom ? song.thumb : gameFile(`/covers/${song.id}.thumb.avif`)}
                    width={48}
                    height={27}
                    loading="lazy"
                    decoding="async"
                    alt=""
                  />
                </td>
                <td>
                  <div className="record-song">
                    {custom ? (
                      <Link
                        to="/charts/custom/$chapter/$song/$level"
                        params={customParams(song)}
                        className="record-title record-pick arrow-link"
                      >
                        <span className="record-name">{song.title}</span>
                        <Arrow />
                      </Link>
                    ) : (
                      <Link
                        to="/charts/$id"
                        params={{ id: song.id }}
                        className="record-title record-pick arrow-link"
                      >
                        <span className="record-name">{song.title}</span>
                        <Arrow />
                      </Link>
                    )}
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
                    {custom ? (
                      <>
                        <Difficulty level="Custom" /> {song.chapter}
                      </>
                    ) : (
                      <ChapterLink chapter={song.chapter} className="chapter-link" />
                    )}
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
