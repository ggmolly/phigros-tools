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
import { Group, score7 } from "./primitives";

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

export function MainMenu({ songs }: { songs: string[] }) {
  const { setChartKey, openSignIn } = useSave();
  const t = useT();
  useEffect(() => {
    if (songs[0]) setChartKey(`${songs[0]}:`);
  }, [songs, setChartKey]);
  return (
    <>
      <Group label={t.menu.label} className="menu">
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
      </Group>
      <p className="menu-more">
        <Link to="/phigrospp" search={{ step: "save" }} className="text-link">
          {t.start.cta}
        </Link>
      </p>
    </>
  );
}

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

// a feature whose release note the site doesn't have yet stays plain text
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
