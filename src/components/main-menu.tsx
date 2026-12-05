import { Link } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { canonicalSongId, catalogSongs } from "../catalog";
import { gameFile } from "../game";
import { useFormat, useT } from "../i18n";
import { calculateRanking, type RankingResult } from "../metrics";
import { countLevels } from "../modules";
import type { Firsts } from "../plays";
import type { Release } from "../releases";
import { useSave } from "../save-context";
import type { Credential, SnapshotV1 } from "../store";
import { Arrow } from "./arrow";
import { ModMedia } from "./mods";
import { ChartName, Watch } from "./player";
import { PlayerTag } from "./plays";
import { Stat, score7 } from "./primitives";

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
 * The no-save state, laid out like the game's main menu: a carousel of Phigros++ and one entry per remembered player
 * (most recently synced first), then Charts. Only the open entry is expanded; the others are retracted to slanted
 * slivers, Charts' leading straight to the chart list. On phones the same entries stack vertically. The ways to open
 * a save without Phigros++ are the links under it. `songs` are the two covers shown when no player's best is.
 */
export function MainMenu({ songs }: { songs: string[] }) {
  const { credentials, snapshots, setChartKey, openSignIn, fileInput } = useSave();
  const t = useT();
  // snapshots are newest first, so a player's first match is their latest.
  const players = credentials
    .map((credential) => {
      const latest = snapshots.find((s) => s.playerId === credential.playerId);
      return { credential, latest, ranking: latest && calculateRanking(latest.document) };
    })
    .sort((a, b) => (b.latest?.capturedAt ?? "").localeCompare(a.latest?.capturedAt ?? ""));
  const keys = ["phigrospp", ...players.map((p) => p.credential.playerId)];
  const [picked, setPicked] = useState<string>();
  const open =
    picked && keys.includes(picked) ? picked : (players[0]?.credential.playerId ?? keys[0]!);
  const userPicked = useRef(false);
  const openEntry = useRef<HTMLElement>(null);

  const art = (key: string) => {
    const best = players.find((p) => p.credential.playerId === key)?.ranking?.best[0];
    return best ? canonicalSongId(best.songId) : songs[0];
  };
  const openArt = art(open);
  // The fog takes the open entry's colours, like it does for the selected chart once a save is open.
  useEffect(() => {
    if (openArt) setChartKey(`${openArt}:`);
  }, [openArt, setChartKey]);

  function reveal() {
    openEntry.current?.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "center" });
  }
  function choose(key: string) {
    userPicked.current = true;
    setPicked(key);
  }
  // biome-ignore lint/correctness/useExhaustiveDependencies: runs when the open entry changes; reveal isn't wrapped in useCallback (the React Compiler handles memoisation).
  useEffect(() => {
    if (!userPicked.current) return;
    openEntry.current?.focus({ preventScroll: true });
    requestAnimationFrame(reveal); // the widening transition ends with another reveal()
  }, [open]);

  return (
    <>
      {/* biome-ignore lint/a11y/useSemanticElements: a fieldset's default styling would need a reset; role="group" labels the carousel. */}
      <div
        className="menu"
        role="group"
        aria-label={t.menu.label}
        onKeyDown={(e) => {
          const step = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
          const next = step && keys[keys.indexOf(open) + step];
          if (next) {
            e.preventDefault();
            choose(next);
          }
        }}
      >
        {keys.map((key) => {
          const player = players.find((p) => p.credential.playerId === key);
          if (key !== open)
            return (
              <section key={key} className="menu-entry">
                <MenuArt song={art(key)} />
                <button type="button" className="menu-sliver" onClick={() => choose(key)}>
                  <Sliver
                    label={player ? (player.credential.nickname ?? key) : t.tabs.phigrospp}
                    sub={player?.ranking && `RKS ${player.ranking.rankingScore.toFixed(2)}`}
                  />
                </button>
              </section>
            );
          return (
            <section
              key={key}
              ref={openEntry}
              tabIndex={-1}
              className="menu-entry is-open"
              aria-labelledby="empty-heading"
              onTransitionEnd={(e) => {
                if (e.target === e.currentTarget && e.propertyName === "flex-basis") reveal();
              }}
            >
              <MenuArt song={art(key)} open />
              {player ? (
                <PlayerCard player={player} />
              ) : (
                <>
                  <MenuHead
                    title={
                      <span className="menu-brand">
                        Phigros<span>++</span>
                      </span>
                    }
                  />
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
                </>
              )}
            </section>
          );
        })}
        <section className="menu-entry">
          <MenuArt song={songs[1]} />
          <Link to="/charts" className="menu-sliver">
            <Sliver label={t.tabs.charts} sub={t.menu.songs(catalogSongs.length)} />
          </Link>
        </section>
      </div>
      <p className="menu-more">
        <Link to="/start" className="text-link">
          {t.start.cta}
        </Link>
        <button type="button" className="text-link" onClick={() => fileInput.current?.click()}>
          {t.home.file}
        </button>
      </p>
    </>
  );
}

function Sliver({ label, sub }: { label: string; sub?: string | false }) {
  return (
    <span className="menu-sliver-text">
      <span className="menu-sliver-label">{label}</span>
      {sub && <span className="menu-sliver-sub">{sub}</span>}
    </span>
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

function MenuHead({ title }: { title: React.ReactNode }) {
  return (
    <div className="menu-head">
      <h1 id="empty-heading" className="menu-title">
        {title}
      </h1>
    </div>
  );
}

function PlayerCard({
  player: { credential, latest, ranking },
}: {
  player: { credential: Credential; latest?: SnapshotV1; ranking?: RankingResult };
}) {
  const { openSnapshot, openSignIn, credentials } = useSave();
  const t = useT();
  const format = useFormat();
  const songs = latest?.document.songs ?? [];
  const counts = countLevels(songs);
  // TapTap's cloud is gone: its logins open the copy this browser kept, to send it to Phigros++
  if (credential.token)
    return (
      <>
        <MenuHead title={credential.nickname ?? credential.playerId} />
        <div className="menu-strip">
          <p className="menu-text">
            {latest ? t.ppp.taptapCard(format.date(latest.capturedAt)) : t.ppp.taptapCardNone}
          </p>
          <div className="menu-actions">
            {!credentials.some((c) => c.signer) && (
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => openSignIn.current?.()}
              >
                {t.ppp.signInTitle}
              </button>
            )}
            {latest && (
              <button
                type="button"
                className="btn menu-play"
                onClick={() => void openSnapshot(latest)}
              >
                {t.ppp.openSave} <Arrow />
              </button>
            )}
          </div>
        </div>
      </>
    );
  return (
    <>
      <MenuHead title={credential.nickname ?? credential.playerId} />
      <div className="menu-strip">
        {ranking ? (
          <div className="stat-row">
            <Stat label="RKS" value={ranking.rankingScore.toFixed(2)} />
            <Stat
              label={t.menu.played}
              value={songs.reduce((sum, song) => sum + song.levels.filter(Boolean).length, 0)}
            />
            <Stat
              label={t.menu.fullCombo}
              value={counts.reduce((sum, count) => sum + count.fc, 0)}
            />
            <Stat label="Phi" value={counts.reduce((sum, count) => sum + count.phi, 0)} />
          </div>
        ) : (
          <p className="menu-text">{t.menu.syncPrompt}</p>
        )}
      </div>
    </>
  );
}
