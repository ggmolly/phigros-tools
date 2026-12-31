import { Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { type CatalogSong, catalogSong, catalogSongs, searchFold } from "../catalog";
import { blankDocument, parseJsonDocument, type SaveDocumentV1 } from "../document";
import { onGame } from "../game";
import { Rich, useFormat, useT } from "../i18n";
import { errorText } from "../i18n/errors";
import { calculateRanking, chartRks } from "../metrics";
import { blankSong, LEVELS, type LevelRecord, mergeSongs, type SongRecord } from "../modules";
import { useSave } from "../save-context";
import { hasKey, KEYS, lockedChapters, setKey, unlock } from "../unlocks";
import { Arrow } from "./arrow";
import { Bring } from "./bring";
import { avatarUrl, Difficulty, DifficultyFilter, Select, Stat, Switch } from "./primitives";

const DRAFT = "rebuild";
const PAGE = 40;
const COLOURS = ["white", "green", "blue", "red", "gold", "rainbow"] as const;

interface Chart {
  song: CatalogSong;
  level: number;
  constant: number;
  fold: string;
}
// hardest first: the charts that make a player's RKS sit near the top
let allCharts: Chart[];
onGame(() => {
  allCharts = catalogSongs
    .flatMap((song) => {
      const fold = searchFold(song.title, song.artist, ...(song.romanized ?? []));
      return song.constants.flatMap((constant, level) =>
        constant ? [{ song, level, constant, fold }] : [],
      );
    })
    .sort((a, b) => b.constant - a.constant);
});

type Typed = { record: LevelRecord; fc: boolean } | null;

// nothing typed means no record, and a full score is a Phi whatever else is typed
function typed(scoreText: string, accuracyText: string, fc: boolean): Typed {
  const score = Math.min(1_000_000, Number.parseInt(scoreText, 10));
  const accuracy = Math.min(100, Number.parseFloat(accuracyText.replace(",", ".")));
  if (Number.isNaN(score) && Number.isNaN(accuracy)) return null;
  const phi = score === 1_000_000;
  return { record: { score: score || 0, accuracy: phi ? 100 : accuracy || 0 }, fc: fc || phi };
}

function ChartRow({
  chart,
  record,
  fc,
  onChange,
}: {
  chart: Chart;
  record?: LevelRecord | null;
  fc: boolean;
  onChange: (value: Typed) => void;
}) {
  const t = useT();
  const r = t.rebuild;
  const name = `${chart.song.title} ${LEVELS[chart.level]}`;
  // fields keep the raw text until blur, then show the parsed record
  function commit(row: HTMLElement, combo = fc) {
    const [score, accuracy] = row.querySelectorAll("input");
    const value = typed(score!.value, accuracy!.value, combo);
    score!.value = value ? String(value.record.score) : "";
    accuracy!.value = value ? String(value.record.accuracy) : "";
    onChange(value);
  }
  return (
    <li className="rebuild-row">
      <span className="rebuild-song">
        {chart.song.title}
        <span className="meta small">{chart.song.artist}</span>
      </span>
      <span className="rebuild-level">
        <Difficulty level={LEVELS[chart.level]!} />
        <span className="meta num">{chart.constant.toFixed(1)}</span>
      </span>
      <input
        className="field num"
        inputMode="numeric"
        pattern="\d{1,7}"
        maxLength={7}
        placeholder={t.song.score}
        aria-label={r.scoreOf(name)}
        defaultValue={record?.score}
        onBlur={(e) => commit(e.currentTarget.parentElement!)}
      />
      <input
        className="field num"
        inputMode="decimal"
        pattern="\d{1,3}([.,]\d{1,4})?"
        maxLength={8}
        placeholder="%"
        aria-label={r.accuracyOf(name)}
        defaultValue={record ? Number(record.accuracy.toFixed(4)) : undefined}
        required={!!record}
        onBlur={(e) => commit(e.currentTarget.parentElement!)}
      />
      <button
        type="button"
        className="seg-option"
        aria-pressed={fc}
        aria-label={r.fcOf(name)}
        disabled={!record}
        onClick={(e) => commit(e.currentTarget.parentElement!, !fc)}
      >
        FC
      </button>
      <span className="meta num">
        {record ? chartRks(record.accuracy, chart.constant).toFixed(2) : ""}
      </span>
    </li>
  );
}

// collection items have no name a player knows, so they are taken or left together
function Keys({
  kind,
  draft,
  onChange,
}: {
  kind: number;
  draft: SaveDocumentV1;
  onChange: (names: string[], on: boolean) => void;
}) {
  const r = useT().rebuild;
  const [open, setOpen] = useState(false);
  const names = Object.keys(KEYS[kind]!);
  const picked = names.filter((name) => hasKey(draft.gameKey, kind, name));
  return (
    <details className="rebuild-keys" onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary>
        {r.kinds[kind]}
        <span className="meta num">{r.picked(picked.length, names.length)}</span>
      </summary>
      <div className="rebuild-actions">
        <button type="button" className="btn btn-ghost" onClick={() => onChange(names, true)}>
          {r.all}
        </button>
        <button type="button" className="btn btn-ghost" onClick={() => onChange(names, false)}>
          {r.clear}
        </button>
      </div>
      {open && kind !== 1 && (
        <ul className="rebuild-key-list">
          {names.map((name) => (
            <li key={name}>
              <label>
                <input
                  type="checkbox"
                  checked={picked.includes(name)}
                  onChange={(e) => onChange([name], e.currentTarget.checked)}
                />
                {name}
              </label>
            </li>
          ))}
        </ul>
      )}
    </details>
  );
}

export function Rebuild() {
  const { credential: profile, home, storageReady, publish, openSignIn } = useSave();
  const t = useT();
  const format = useFormat();
  const r = t.rebuild;
  const [draft, setDraft] = useState(blankDocument);
  // row fields read the draft only when mounted, so a draft loaded from elsewhere remounts them
  const [version, setVersion] = useState(0);
  const [query, setQuery] = useState("");
  const [level, setLevel] = useState("");
  const [typedOnly, setTypedOnly] = useState(false);
  const [shown, setShown] = useState(PAGE);
  const [phrase, setPhrase] = useState<{ seed: Uint8Array; words: string[] }>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);
  // biome-ignore lint/correctness/useExhaustiveDependencies: runs once, when the browser's storage has been read
  useEffect(() => {
    if (!storageReady) return;
    const kept = localStorage.getItem(DRAFT);
    try {
      if (kept) setDraft(parseJsonDocument(kept));
      // a signed-in player starts from their profile's save
      else if (home?.document && !home.document.warnings) setDraft(home.document);
    } catch {
      // a draft from an older phigros.tools that this one can't read
      localStorage.removeItem(DRAFT);
    }
    setVersion((v) => v + 1);
  }, [storageReady]);
  useEffect(() => {
    if (version && !done) localStorage.setItem(DRAFT, JSON.stringify(draft));
  }, [draft, version, done]);

  const songs = new Map(draft.songs.map((song) => [song.songId, song]));
  const ranking = calculateRanking({ songs: draft.songs });
  const fold = searchFold(query);
  const charts = allCharts.filter(
    (chart) =>
      (level === "" || chart.level === Number(level)) &&
      chart.fold.includes(fold) &&
      (!typedOnly || songs.get(chart.song.id)?.levels[chart.level]),
  );
  const userProfile = draft.profile!;
  const rank = draft.gameProgress.challengeModeRank;

  function setRecord(chart: Chart, value: Typed) {
    setDraft((doc) => {
      const old =
        doc.songs.find((song) => song.songId === chart.song.id) ?? blankSong(chart.song.id);
      const levels = old.levels.with(chart.level, value?.record ?? null) as SongRecord["levels"];
      const fc = value?.fc ? old.fc | (1 << chart.level) : old.fc & ~(1 << chart.level);
      const others = doc.songs.filter((song) => song !== old);
      return {
        ...doc,
        songs: levels.some(Boolean) || old.legacy ? [...others, { ...old, fc, levels }] : others,
      };
    });
  }
  // over the draft's songs, or over a whole save when there's one
  function bring(songs: SongRecord[], save?: SaveDocumentV1) {
    setDraft((doc) => ({ ...(save ?? doc), songs: mergeSongs(doc.songs, songs) }));
    setVersion((v) => v + 1);
  }
  const setProfile = (change: Partial<typeof userProfile>) =>
    setDraft((doc) => ({ ...doc, profile: { ...doc.profile!, ...change } }));
  const setRank = (value: number) =>
    setDraft((doc) => ({
      ...doc,
      gameProgress: { ...doc.gameProgress, challengeModeRank: value },
    }));
  function setKeys(kind: number, names: string[], on: boolean) {
    setDraft((doc) => {
      const gameKey = structuredClone(doc.gameKey);
      for (const name of names) setKey(gameKey, kind, name, on);
      return { ...doc, gameKey };
    });
  }
  function reset() {
    if (!confirm(r.resetConfirm)) return;
    setDraft(blankDocument());
    setVersion((v) => v + 1);
    setPhrase(undefined);
  }
  async function submit(form: HTMLFormElement) {
    setError("");
    if (!draft.songs.length) return setError(r.empty);
    // a new profile shows its password first and is created once the player confirms they saved it
    if (!profile && !phrase) return setPhrase((await import("../phigrospp")).newPhrase());
    setBusy(true);
    try {
      const name = String(new FormData(form).get("name") ?? "");
      await publish(unlock(draft), profile ? undefined : { name, seed: phrase!.seed });
      localStorage.removeItem(DRAFT);
      setDone(true);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  const sent = profile && !phrase;
  if (done)
    return (
      <section className="panel" role="status">
        <h1 className="panel-title">{sent ? r.sent : r.done}</h1>
        {sent ? (
          <p className="meta">{r.sentText}</p>
        ) : (
          <ol className="guide-steps">
            {[r.done1, r.done2, r.done3].map((step) => (
              <li key={step}>
                <Rich text={step} />
              </li>
            ))}
          </ol>
        )}
        <div className="rebuild-actions">
          <Link to="/" className="btn">
            {r.open} <Arrow />
          </Link>
          {!sent && (
            <Link to="/phigrospp" className="btn btn-ghost">
              {t.ppp.get}
            </Link>
          )}
        </div>
      </section>
    );
  return (
    <>
      <section className="panel">
        <h1 className="panel-title">{r.title}</h1>
        <p className="meta rebuild-lead">{r.description}</p>
        {profile && <p className="warning">{r.editing}</p>}
      </section>
      <Bring
        onScores={bring}
        // a save this site reads only in part gives its scores alone
        onSave={(save) => bring(save.songs, save.warnings ? undefined : save)}
      />
      <section className="panel rebuild-records">
        <div className="rebuild-stats">
          <Stat label="RKS" value={ranking.rankingScore.toFixed(2)} />
          <Stat label={r.charts} value={ranking.charts.length} />
          <Stat label={r.best} value={ranking.best.length} total={27} />
          <Stat label={r.phi} value={ranking.phi.length} total={3} />
        </div>
        <h2 className="panel-title">{r.records}</h2>
        <search className="filters">
          <input
            type="search"
            className="field search-field"
            placeholder={t.charts.searchLabel}
            aria-label={t.charts.searchLabel}
            value={query}
            onChange={(e) => {
              setQuery(e.currentTarget.value);
              setShown(PAGE);
            }}
          />
          <DifficultyFilter value={level} onChange={setLevel} />
          <span className="switch-field">
            {r.typed}
            <Switch checked={typedOnly} label={r.typed} onChange={setTypedOnly} />
          </span>
        </search>
        {charts.length ? (
          <ul className="rebuild-rows">
            {charts.slice(0, shown).map((chart) => {
              const song = songs.get(chart.song.id);
              return (
                <ChartRow
                  key={`${version}:${chart.song.id}:${chart.level}`}
                  chart={chart}
                  record={song?.levels[chart.level]}
                  fc={Boolean(((song?.fc ?? 0) >> chart.level) & 1)}
                  onChange={(value) => setRecord(chart, value)}
                />
              );
            })}
          </ul>
        ) : (
          <p className="meta">{t.charts.empty}</p>
        )}
        {charts.length > shown && (
          <button type="button" className="btn btn-ghost" onClick={() => setShown(shown + PAGE)}>
            {r.more(Math.min(PAGE, charts.length - shown))}
          </button>
        )}
      </section>
      <section className="panel">
        <h2 className="panel-title">{r.profile}</h2>
        <div className="rebuild-profile">
          <img src={avatarUrl(userProfile.avatar)} alt="" width="64" height="64" />
          <Select
            label={r.avatar}
            value={userProfile.avatar}
            onChange={(e) => setProfile({ avatar: e.currentTarget.value })}
          >
            <option value="">{r.none}</option>
            {Object.keys(KEYS[3]!).map((name) => (
              <option key={name}>{name}</option>
            ))}
          </Select>
          <Select
            label={r.background}
            value={userProfile.background}
            onChange={(e) => setProfile({ background: e.currentTarget.value })}
          >
            <option value="">{r.none}</option>
            {/* a save names its background by the song's id */}
            {catalogSongs.map((song) => (
              <option key={song.id} value={`${song.id}.0`}>
                {song.title}
              </option>
            ))}
            {userProfile.background &&
              !catalogSongs.some((song) => `${song.id}.0` === userProfile.background) && (
                <option>{userProfile.background}</option>
              )}
          </Select>
          <Select
            label={r.challenge}
            value={rank ? Math.floor(rank / 100) : ""}
            onChange={(e) =>
              setRank(
                e.currentTarget.value ? Number(e.currentTarget.value) * 100 + (rank % 100 || 3) : 0,
              )
            }
          >
            <option value="">{r.challengeNone}</option>
            {COLOURS.map((colour, index) => (
              <option key={colour} value={index}>
                {t.common.challenge[colour]}
              </option>
            ))}
          </Select>
          {rank > 0 && (
            <label className="select">
              <span className="select-label">{r.level}</span>
              <input
                key={version}
                className="field num rebuild-level-field"
                inputMode="numeric"
                pattern="\d{1,2}"
                maxLength={2}
                defaultValue={rank % 100}
                onBlur={(e) =>
                  setRank(
                    Math.floor(rank / 100) * 100 +
                      Math.max(1, Number.parseInt(e.currentTarget.value, 10) || 1),
                  )
                }
              />
            </label>
          )}
          <label className="select rebuild-intro">
            <span className="select-label">{r.intro}</span>
            <input
              key={version}
              className="field"
              maxLength={100}
              defaultValue={userProfile.intro}
              onBlur={(e) => setProfile({ intro: e.currentTarget.value })}
            />
          </label>
        </div>
      </section>
      <section className="panel">
        <h2 className="panel-title">{r.unlocks}</h2>
        <p className="meta rebuild-lead">{r.unlocksText}</p>
        {r.kinds.map((kind, index) => (
          <Keys
            key={kind}
            kind={index}
            draft={draft}
            onChange={(names, on) => setKeys(index, names, on)}
          />
        ))}
      </section>
      <form
        className="panel rebuild-finish"
        onSubmit={(e) => {
          e.preventDefault();
          void submit(e.currentTarget);
        }}
      >
        <h2 className="panel-title">{profile ? r.send : r.finish}</h2>
        {!profile && !phrase && (
          <>
            <p className="warning">{r.existing}</p>
            <button type="button" className="btn" onClick={() => openSignIn.current?.()}>
              {t.ppp.signIn} <Arrow />
            </button>
          </>
        )}
        {!profile && (
          <label className="select">
            <span className="select-label">{r.name}</span>
            <input
              name="name"
              className="field"
              required
              maxLength={32}
              autoComplete="nickname"
              aria-describedby="rebuild-name-help"
              readOnly={!!phrase}
            />
            <span id="rebuild-name-help" className="meta small">
              {r.nameHelp}
            </span>
          </label>
        )}
        {phrase && (
          <div className="rebuild-phrase">
            <h3>{r.words}</h3>
            <p className="meta">{r.wordsText}</p>
            <ol className="ppp-words">
              {phrase.words.map((word, index) => (
                // biome-ignore lint/suspicious/noArrayIndexKey: a phrase's words never move, and may repeat
                <li key={index}>{word}</li>
              ))}
            </ol>
          </div>
        )}
        {lockedChapters(draft.songs).map(({ song, gate, score, have }) => (
          <p key={song} className="warning">
            {typeof gate === "number"
              ? r.lockedLegacy(catalogSong(song)!.chapter, gate, have, format.number(score))
              : r.locked(
                  catalogSong(song)!.chapter,
                  catalogSong(gate)!.title,
                  format.number(score),
                )}
          </p>
        ))}
        <p className="meta">{t.start.declared}</p>
        <p role="status" className="negative" hidden={!error}>
          {error}
        </p>
        <div className="rebuild-actions">
          <button type="submit" className="btn" disabled={busy}>
            {busy ? r.working : profile ? r.send : phrase ? r.saved : r.create} <Arrow />
          </button>
          <button type="button" className="text-link" onClick={reset}>
            {r.reset}
          </button>
        </div>
      </form>
    </>
  );
}
