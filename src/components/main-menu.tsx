import { Link } from "@tanstack/react-router";
import { useEffect } from "react";
import { catalogSongs } from "../catalog";
import { gameFile } from "../game";
import { useFormat, useT } from "../i18n";
import type { Firsts } from "../plays";
import type { Release } from "../releases";
import { useSave } from "../save-context";
import { Arrow } from "./arrow";
import { ModMedia } from "./mods";
import { ChartName, Watch } from "./player";
import { PlayerTag } from "./plays";
import { score7 } from "./primitives";

function MenuArt({ song, open }: { song?: string; open?: boolean }) {
  return (
    <span className="menu-art" aria-hidden="true">
      {song && (
        <img
          key={song}
          src={gameFile(`/covers/${song}.avif`)}
          alt=""
          fetchPriority={open ? "high" : undefined}
        />
      )}
    </span>
  );
}

/**
 * The signed-out home, laid out like the game's main menu: the Phigros++ entry open, then Charts retracted to a
 * slanted sliver leading to the chart list. On phones they stack vertically. `songs` are their two covers.
 */
export function MainMenu({ songs }: { songs: string[] }) {
  const { setChartKey, openSignIn } = useSave();
  const t = useT();
  // the fog takes the open entry's colours, like it does for the selected chart once signed in
  useEffect(() => {
    if (songs[0]) setChartKey(`${songs[0]}:`);
  }, [songs, setChartKey]);
  return (
    <>
      {/* biome-ignore lint/a11y/useSemanticElements: a fieldset's default styling would need a reset; role="group" labels the menu. */}
      <div className="menu" role="group" aria-label={t.menu.label}>
        <section className="menu-entry is-open" aria-labelledby="empty-heading">
          <MenuArt song={songs[0]} open />
          <div className="menu-head">
            <h1 id="empty-heading" className="menu-title">
              <span className="menu-brand">
                Phigros<span>++</span>
              </span>
            </h1>
          </div>
          <div className="menu-strip">
            <p className="menu-text">{t.pppPage.description}</p>
            <div className="menu-actions">
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => openSignIn.current?.()}
              >
                {t.ppp.signIn}
              </button>
              <Link to="/phigrospp" className="btn menu-play">
                {t.ppp.get} <Arrow />
              </Link>
            </div>
          </div>
        </section>
        <section className="menu-entry">
          <MenuArt song={songs[1]} />
          <Link to="/charts" className="menu-sliver">
            <span className="menu-sliver-text">
              <span className="menu-sliver-label">{t.tabs.charts}</span>
              <span className="menu-sliver-sub">{t.menu.songs(catalogSongs.length)}</span>
            </span>
          </Link>
        </section>
      </div>
      <p className="menu-more">
        <Link to="/start" className="text-link">
          {t.start.cta}
        </Link>
      </p>
    </>
  );
}

/** The latest verified replays that took rank 1 on their chart, then a link to the open rooms when there are some. */
export function LatestFirsts({ firsts, rooms }: Firsts) {
  const t = useT();
  const format = useFormat();
  if (!firsts.length && !rooms) return null;
  return (
    <section className="panel home-firsts">
      <ol className="profile-list">
        {firsts.map((first) => (
          <li key={`${first.date}:${first.player.id}`}>
            <PlayerTag player={first.player} />
            <span>
              <span className="meta">{t.profile.achieved(format.number(1))}</span>
              <ChartName chart={first} />
            </span>
            <span className="num">{score7(first.score)}</span>
            <span className="meta">{format.date(first.date)}</span>
            <Watch replay={first.replay} />
          </li>
        ))}
      </ol>
      {rooms > 0 && (
        <Link to="/rooms" className="text-link">
          {t.home.openRooms(rooms)}
        </Link>
      )}
    </section>
  );
}

/**
 * What Phigros++ adds to the game, each told by the release note that brought it: its cover, and a link to it.
 * A note the site doesn't have yet leaves its text alone.
 */
export function Features({ notes }: { notes: Release[] }) {
  const t = useT();
  return (
    <section className="mods-page home-adds" aria-labelledby="adds-heading">
      <div className="leaderboard-head">
        <h2 id="adds-heading">{t.home.adds}</h2>
        <Link to="/releases" className="btn btn-ghost">
          {t.releasesPage.title} <Arrow />
        </Link>
      </div>
      <ul className="mods">
        {Object.entries(t.home.features).map(([slug, { title, text }]) => {
          const shown = notes.find((note) => note.slug === slug)?.shown;
          return (
            <li key={slug}>
              <article className="panel mod">
                {shown && <ModMedia {...shown} folder="/releases/" slanted />}
                <h3 className="mod-name">
                  <Link className="card-link" to="/releases/$slug" params={{ slug }}>
                    {title}
                  </Link>
                </h3>
                <p className="mod-text">{text}</p>
              </article>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
