import {
  Accordion,
  Alert,
  ArrowRight,
  Button,
  Checkbox,
  Cover,
  Empty,
  Field,
  FieldHint,
  FieldLabel,
  Input,
  InputNumber,
  ListItem,
  Panel,
  PanelBody,
  PanelFold,
  PanelToggle,
  Search,
  Select,
  Setting,
  Stat,
  StatLabel,
  Stats,
  StatValue,
  Switch,
  ToggleButton,
} from "judgeline";
import { type ReactNode, useEffect, useState } from "react";
import { type CatalogSong, catalogSong, catalogSongs, searchFold } from "../catalog";
import { blankDocument, parseJsonDocument, type SaveDocumentV1 } from "../document";
import { onGame } from "../game";
import { Rich, useFormat, useLocale, useT } from "../i18n";
import { errorText } from "../i18n/errors";
import { calculateRanking, chartRks } from "../metrics";
import { blankSong, LEVELS, type LevelRecord, mergeSongs, type SongRecord } from "../modules";
import { useSave } from "../save-context";
import { hasKey, KEYS, lockedChapters, setKey, unlock } from "../unlocks";
import { Bring } from "./bring";
import { PageHead } from "./chrome";
import { ToButton } from "./links";
import { Avatar, Difficulty, DifficultyFilter, Note, Section } from "./primitives";

const DRAFT = "rebuild";
const PAGE = 40;
const INVALID = "user-invalid:border-red! user-invalid:ring-red!";
const ACTIONS = "flex flex-wrap items-center gap-x-5 gap-y-3 px-1";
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
    <ListItem className="grid grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_auto_2.75rem] items-center gap-x-2 gap-y-2 px-3 py-2 md:gap-x-3 md:grid-cols-[minmax(0,1fr)_6.5rem_7.5rem_6.5rem_auto_3rem] md:px-4 md:py-1.5">
      <span className="col-span-2 min-w-0 md:col-span-1">
        <span className="block truncate">{chart.song.title}</span>
        <span className="block truncate text-dim text-sm">{chart.song.artist}</span>
      </span>
      <span className="col-span-2 flex items-center gap-2 justify-self-end md:col-span-1 md:justify-self-start">
        <Difficulty level={LEVELS[chart.level]!} />
        <span className="text-dim">{chart.constant.toFixed(1)}</span>
      </span>
      <Input
        className={`px-2.5 ${INVALID}`}
        inputMode="numeric"
        pattern="\d{1,7}"
        maxLength={7}
        placeholder={t.song.score}
        aria-label={r.scoreOf(name)}
        defaultValue={record?.score}
        onBlur={(e) => commit(e.currentTarget.parentElement!)}
      />
      <Input
        className={`px-2.5 ${INVALID}`}
        inputMode="decimal"
        pattern="\d{1,3}([.,]\d{1,4})?"
        maxLength={8}
        placeholder="%"
        aria-label={r.accuracyOf(name)}
        defaultValue={record ? Number(record.accuracy.toFixed(4)) : undefined}
        required={!!record}
        onBlur={(e) => commit(e.currentTarget.parentElement!)}
      />
      <ToggleButton
        className="mx-1 min-h-10 min-w-14 text-white disabled:opacity-40"
        pressed={fc}
        aria-label={r.fcOf(name)}
        disabled={!record}
        onClick={(e) => commit(e.currentTarget.parentElement!, !fc)}
      >
        FC
      </ToggleButton>
      <span className="text-end text-dim">
        {record ? chartRks(record.accuracy, chart.constant).toFixed(2) : ""}
      </span>
    </ListItem>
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
    <Panel>
      <PanelFold onToggle={(e) => setOpen(e.currentTarget.open)}>
        <PanelToggle>
          {r.kinds[kind]}
          <span className="ms-auto text-base text-dim">
            {r.picked(picked.length, names.length)}
          </span>
        </PanelToggle>
        <PanelBody>
          <div className={ACTIONS}>
            <Button look="glass" onClick={() => onChange(names, true)}>
              {r.all}
            </Button>
            <Button look="glass" onClick={() => onChange(names, false)}>
              {r.clear}
            </Button>
          </div>
          {open && kind !== 1 && (
            <ul className="mt-4 grid grid-cols-[repeat(auto-fill,minmax(min(15rem,100%),1fr))] gap-x-4">
              {names.map((name) => (
                <li key={name}>
                  <Checkbox
                    className="min-h-9 text-base wrap-anywhere"
                    checked={picked.includes(name)}
                    onChange={(e) => onChange([name], e.currentTarget.checked)}
                  >
                    {name}
                  </Checkbox>
                </li>
              ))}
            </ul>
          )}
        </PanelBody>
      </PanelFold>
    </Panel>
  );
}

const WARNING = "bg-black/45 px-4 py-2";

function Total({ label, value, of }: { label: string; value: ReactNode; of?: number }) {
  return (
    <Stat className="min-w-0 px-2">
      <StatLabel>{label}</StatLabel>
      <StatValue className="text-2xl sm:text-3xl">
        {value}
        {of && <span className="text-dim text-sm">/{of}</span>}
      </StatValue>
    </Stat>
  );
}

export function Rebuild() {
  const { credential: profile, home, storageReady, publish, openSignIn } = useSave();
  const t = useT();
  const format = useFormat();
  const locale = useLocale();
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
      <Section level={1} title={sent ? r.sent : r.done} role="status">
        {sent ? (
          <p className="text-dim">{r.sentText}</p>
        ) : (
          <ol className="grid list-decimal gap-2.5 ps-6">
            {[r.done1, r.done2, r.done3].map((step) => (
              <li key={step}>
                <Rich text={step} />
              </li>
            ))}
          </ol>
        )}
        <div className={`mt-5 ${ACTIONS}`}>
          <ToButton to="/">
            {r.open} <ArrowRight className="size-5" />
          </ToButton>
          {!sent && (
            <ToButton to="/phigrospp" look="glass">
              {t.ppp.get}
            </ToButton>
          )}
        </div>
      </Section>
    );
  return (
    <>
      <PageHead title={r.title} intro={r.description} />
      {profile && <Alert className={WARNING}>{r.editing}</Alert>}
      <Bring
        onScores={bring}
        // a save this site reads only in part gives its scores alone
        onSave={(save) => bring(save.songs, save.warnings ? undefined : save)}
      />
      <Section title={r.records}>
        {/* the RKS stays in sight while scores are typed, to compare with the game's */}
        <Stats className="sticky top-0 z-2 -mx-4 mb-4 flex-nowrap bg-[#150f17] px-6 py-2 sm:-mx-7 sm:px-9 md:top-(--topbar)">
          <Total label="RKS" value={ranking.rankingScore.toFixed(2)} />
          <Total label={r.charts} value={ranking.charts.length} />
          <Total label={r.best} value={ranking.best.length} of={27} />
          <Total label={r.phi} value={ranking.phi.length} of={3} />
        </Stats>
        <search className="mb-4 flex flex-wrap items-center gap-x-5 gap-y-3">
          <Input
            type="search"
            className="sm:w-72"
            placeholder={t.charts.searchLabel}
            aria-label={t.charts.searchLabel}
            value={query}
            onChange={(e) => {
              setQuery(e.currentTarget.value);
              setShown(PAGE);
            }}
          />
          <DifficultyFilter value={level} onChange={setLevel} />
          <Setting>
            <FieldLabel className="text-base">{r.typed}</FieldLabel>
            <Switch checked={typedOnly} onChange={(e) => setTypedOnly(e.currentTarget.checked)} />
          </Setting>
        </search>
        {charts.length ? (
          <ul className="grid gap-1.5">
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
          <Empty>
            <Search />
            {t.charts.empty}
          </Empty>
        )}
        {charts.length > shown && (
          <Button look="glass" className="mx-1 mt-4" onClick={() => setShown(shown + PAGE)}>
            {r.more(Math.min(PAGE, charts.length - shown))}
          </Button>
        )}
      </Section>
      <Section title={r.profile}>
        <div className="grid max-w-3xl gap-3">
          <Field>
            <FieldLabel>{r.avatar}</FieldLabel>
            <div className="flex items-center gap-4 ps-2">
              <Cover className="h-16 w-18">
                <Avatar key={userProfile.avatar} name={userProfile.avatar} />
              </Cover>
              <Select
                className="min-w-0 flex-1"
                value={userProfile.avatar}
                onChange={(e) => setProfile({ avatar: e.currentTarget.value })}
              >
                <option value="">{r.none}</option>
                {Object.keys(KEYS[3]!).map((name) => (
                  <option key={name}>{name}</option>
                ))}
              </Select>
            </div>
          </Field>
          <Field>
            <FieldLabel>{r.background}</FieldLabel>
            <Select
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
          </Field>
          <Field>
            <FieldLabel>{r.challenge}</FieldLabel>
            <Select
              value={rank ? Math.floor(rank / 100) : ""}
              onChange={(e) =>
                setRank(
                  e.currentTarget.value
                    ? Number(e.currentTarget.value) * 100 + (rank % 100 || 3)
                    : 0,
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
          </Field>
          {rank > 0 && (
            <Field>
              <FieldLabel>{r.level}</FieldLabel>
              <InputNumber
                className="text-start"
                value={rank % 100}
                onValueChange={(value = 1) => setRank(Math.floor(rank / 100) * 100 + value)}
                min={1}
                max={99}
                locale={locale}
              />
            </Field>
          )}
          <Field>
            <FieldLabel>{r.intro}</FieldLabel>
            <Input
              key={version}
              maxLength={100}
              defaultValue={userProfile.intro}
              onBlur={(e) => setProfile({ intro: e.currentTarget.value })}
            />
          </Field>
        </div>
      </Section>
      <Section title={r.unlocks}>
        <p className="mb-4 max-w-3xl text-dim">{r.unlocksText}</p>
        <Accordion>
          {r.kinds.map((kind, index) => (
            <Keys
              key={kind}
              kind={index}
              draft={draft}
              onChange={(names, on) => setKeys(index, names, on)}
            />
          ))}
        </Accordion>
      </Section>
      <Section title={profile ? r.send : r.finish}>
        <form
          className="grid justify-items-start gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            void submit(e.currentTarget);
          }}
        >
          {!profile && !phrase && (
            <>
              <Alert className={WARNING}>{r.existing}</Alert>
              <Button className="mx-1" onClick={() => openSignIn.current?.()}>
                {t.ppp.signIn} <ArrowRight className="size-5" />
              </Button>
            </>
          )}
          {!profile && (
            <Field className="w-full max-w-3xl">
              <FieldLabel>{r.name}</FieldLabel>
              <Input
                name="name"
                className={INVALID}
                required
                maxLength={32}
                autoComplete="nickname"
                readOnly={!!phrase}
              />
              <FieldHint>{r.nameHelp}</FieldHint>
            </Field>
          )}
          {phrase && (
            <div className="w-full max-w-3xl">
              <h3 className="text-xl">{r.words}</h3>
              <p className="mt-1 text-dim">{r.wordsText}</p>
              <ol className="mt-3.5 grid grid-cols-2 gap-2 px-1 sm:grid-cols-4">
                {phrase.words.map((word, index) => (
                  // biome-ignore lint/suspicious/noArrayIndexKey: a phrase's words never move, and may repeat
                  <li key={index} className="plate plate-fill px-4 py-1">
                    <span aria-hidden="true" className="me-2 select-none text-dim text-xs">
                      {index + 1}
                    </span>
                    {word}
                  </li>
                ))}
              </ol>
            </div>
          )}
          {lockedChapters(draft.songs).map(({ song, gate, score, have }) => (
            <Alert key={song} className={WARNING}>
              {typeof gate === "number"
                ? r.lockedLegacy(catalogSong(song)!.chapter, gate, have, format.number(score))
                : r.locked(
                    catalogSong(song)!.chapter,
                    catalogSong(gate)!.title,
                    format.number(score),
                  )}
            </Alert>
          ))}
          <Note>{t.start.declared}</Note>
          <p role="status" className="text-red" hidden={!error}>
            {error}
          </p>
          <div className={ACTIONS}>
            <Button type="submit" disabled={busy}>
              {busy ? r.working : profile ? r.send : phrase ? r.saved : r.create}{" "}
              <ArrowRight className="size-5" />
            </Button>
            <Button look="glass" onClick={reset}>
              {r.reset}
            </Button>
          </div>
        </form>
      </Section>
    </>
  );
}
