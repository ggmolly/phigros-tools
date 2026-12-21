import { Link } from "@tanstack/react-router";
import { useRef, useState } from "react";
import type { Asked } from "../../admin";
import { FAN_SITES, fanSource, fanWorth } from "../../fancharts";
import { DAY, type PunishmentKind, permanent } from "../../punishments";
import { SITE } from "../../site";
import { DialogHead, Group, Switch } from "../primitives";
import { REPLAYS, STATUSES, why } from "./game";
import {
  Act,
  Ask,
  ago,
  Chip,
  type Column,
  chartName,
  Failed,
  Listing,
  Panel,
  Pick,
  Player,
  route,
  searching,
  size,
  Table,
  Tile,
  Tiles,
  tag,
  useAdmin,
  when,
} from "./shared";

function FoundPlayers({ typed }: { typed: string }) {
  const { data, error, again } = useAdmin("player", `q=${encodeURIComponent(typed)}`);
  return (
    <>
      <Failed error={error} />
      {data?.length === 0 && <p className="meta">No player has this name or id.</p>}
      {data?.map((player) => (
        <div key={player.id} className="admin-found">
          <div className="admin-found-head">
            <h3>
              {tag(player)}
              {player.roles.map((role) => (
                <Chip key={role} kind="new">
                  {role}
                </Chip>
              ))}
              <Listing
                of={{
                  unlisted: player.unlisted,
                  punished:
                    player.punishments.find(({ state }) => state === "active")?.kind ?? null,
                }}
              />
            </h3>
          </div>
          <p className="admin-acts">
            <Link to="/players/$id" params={{ id: player.id }}>
              Page
            </Link>
            <Link to="/admin" search={searching(`player:=${player.id}`)}>
              Logs
            </Link>
            <Link to="/admin" search={{ tab: "tools", player: player.id }}>
              Replays
            </Link>
            <span className="admin-ids">
              <span>id {player.id}</span>
              <span className="admin-key" title={player.key}>
                key {player.key}
              </span>
            </span>
          </p>
          <Tiles>
            <Tile label="RKS" value={player.rks.toFixed(2)} />
            <Tile label="Songs played" value={player.counts.plays} />
            <Tile label="Replays verified" value={player.counts.verified} />
            <Tile label="Unverified" value={player.counts.unverified} />
            <Tile label="Cheated" value={player.counts.cheated} />
            <Tile label="Pending" value={player.counts.pending} />
            <Tile label="Friends asked" value={player.counts.friends} />
            <Tile label="Save" value={player.save ? size(player.save.size) : "none"} />
          </Tiles>
          <Table
            first={8}
            columns={[
              { name: "What", of: ([what]) => what },
              { name: "When", of: ([, at]) => at, show: ([, at]) => when(at) },
            ]}
            rows={[
              ["Made", player.created] as [string, number],
              ["Seen", player.seen] as [string, number],
              ...(player.save ? [["Save uploaded", player.save.updated] as [string, number]] : []),
              ...player.devices.map((device): [string, number] => [
                `Device ${device.name}${device.removed ? ", removed" : ""}`,
                device.added,
              ]),
            ]}
          />
          <Punish player={player} then={again} />
        </div>
      ))}
    </>
  );
}

function FoundReplay({ typed }: { typed: string }) {
  const { data, error, again } = useAdmin("replay", `q=${encodeURIComponent(typed)}`);
  if (error) return <Failed error={error} />;
  if (data === undefined) return null;
  if (!data) return <p className="meta">No replay has this sha256.</p>;
  return (
    <div className="admin-found">
      <h3>
        {chartName(data.song, data.level)}{" "}
        <span className="admin-judged">
          <i style={{ background: STATUSES[data.status] }} />
          {data.status}
        </span>
      </h3>
      <p className="admin-acts">
        <Link to="/replays/$id" params={{ id: data.sha256 }}>
          Watch
        </Link>
        <Player id={data.player}>{tag(data)}</Player>
        <Link to="/admin" search={searching(`sha256:=${data.sha256}`)}>
          Logs
        </Link>
        <span>sent {when(data.created)}</span>
      </p>
      <Tiles>
        <Tile label="Score" value={data.score} />
        <Tile label="Game version" value={String(data.game)} />
        <Tile label="Modifiers" value={data.mods} />
        <Tile label="Timing" value={data.timing?.toFixed(2) ?? "none"} />
      </Tiles>
      {data.status !== "verified" && data.result && <p className="warning">{why(data)}</p>}
      {data.result && <pre>{JSON.stringify(data.result, null, 2)}</pre>}
      {data.status === "unverified" && (
        <Act what="judge" text={data.sha256} then={again}>
          Judge it again
        </Act>
      )}
    </div>
  );
}

function DeadLetters() {
  const { data, error, again } = useAdmin("dead");
  const letters = data ?? [];
  return (
    <Panel
      title="Dead Letters"
      side={<span className="panel-count">{letters.length} replays</span>}
    >
      <p className="meta">
        Replays the worker couldn’t judge wait here. A game update judges them again on its own.
      </p>
      <Failed error={error} />
      <Table
        rows={letters}
        first={15}
        id={(letter) => letter.sha256}
        columns={[
          ...REPLAYS,
          { name: "Why", of: (letter) => letter.reason },
          { name: "Put aside", of: (letter) => letter.at, show: (letter) => when(letter.at) },
        ]}
        more={(letter) => (
          <p className="admin-acts">
            <Link to="/replays/$id" params={{ id: letter.sha256 }}>
              Watch
            </Link>
            <Act what="retryDead" text={letter.sha256} then={again}>
              Judge it again
            </Act>
            <Act
              what="dropDead"
              text={letter.sha256}
              sure="Drop this replay and its file?"
              then={again}
              ghost
            >
              Drop it
            </Act>
          </p>
        )}
        empty="No replay waits here."
      />
      {letters.length > 0 && (
        <p className="admin-acts">
          <Act what="retryDead" sure={`Judge the ${letters.length} replays again?`} then={again}>
            Judge all again
          </Act>
          <Act
            what="dropDead"
            sure={`Drop the ${letters.length} replays and their files?`}
            then={again}
            ghost
          >
            Drop all
          </Act>
        </p>
      )}
    </Panel>
  );
}

function FanCharts() {
  const { data, error, again } = useAdmin("fans");
  const charts = data ?? [];
  return (
    <Panel title="Fan Charts" side={<span className="panel-count">{charts.length} charts</span>}>
      <p className="meta">
        A hidden chart’s leaderboard is neither listed nor shown. Its replays are still judged.
      </p>
      <Failed error={error} />
      <Table
        rows={charts}
        first={15}
        id={(chart) => chart.board}
        columns={[
          { name: "Chart", of: (chart) => chart.title },
          { name: "Charter", of: (chart) => chart.charter },
          { name: "Site", of: (chart) => FAN_SITES[chart.site] },
          { name: "Worth", of: (chart) => fanWorth(chart.worth) },
          { name: "Hidden", of: (chart) => (chart.hidden ? "Hidden" : "") },
        ]}
        more={(chart) => {
          const source = fanSource(chart);
          return (
            <p className="admin-acts">
              <Link to="/leaderboard/fan/$id" params={{ id: chart.board }}>
                Leaderboard
              </Link>
              {source && (
                <a href={source} rel="noreferrer" target="_blank">
                  On its site
                </a>
              )}
              <Act what={chart.hidden ? "showFan" : "hideFan"} text={chart.board} then={again}>
                {chart.hidden ? "Show it" : "Hide it"}
              </Act>
            </p>
          );
        }}
        empty="No fan chart has a replay yet."
      />
    </Panel>
  );
}

function Tokens() {
  const { data, error, again } = useAdmin("tokens");
  const [made, setMade] = useState("");
  const [said, setSaid] = useState("");
  const tokens = data ?? [];
  const make = async (form: HTMLFormElement) => {
    const name = String(new FormData(form).get("name"));
    const response = await fetch("/api/admin/token", { method: "POST", body: name });
    if (!response.ok) return setSaid(`Refused with ${response.status}`);
    setSaid("");
    setMade((await response.json()).token);
    form.reset();
    again();
  };
  return (
    <Panel title="Agent Tokens" side={<span className="panel-count">{tokens.length} tokens</span>}>
      <p className="meta">
        A token lets an agent read the roadmap, the errors and the logs, move an idea’s stage and
        mark errors through the MCP server at {SITE}/api/mcp, as the admin who made it, and opens
        nothing else.
      </p>
      <form
        className="admin-search"
        onSubmit={(event) => {
          event.preventDefault();
          void make(event.currentTarget).catch((error: Error) => setSaid(error.message));
        }}
      >
        <input
          className="field"
          name="name"
          required
          maxLength={32}
          aria-label="What the token is for"
          placeholder="What it’s for, as Claude Code on the laptop"
          autoComplete="off"
        />
        <button type="submit" className="btn">
          Make a token
        </button>
      </form>
      <Failed error={error ?? said} />
      {made && (
        <div className="admin-found">
          <p className="warning">
            This token is shown this once. The agent sends it with each request as this header.
          </p>
          <pre>Authorization: Bearer {made}</pre>
        </div>
      )}
      <Table
        rows={tokens}
        first={15}
        id={(token) => token.id}
        columns={[
          { name: "Name", of: (token) => token.name },
          {
            name: "Admin",
            of: (token) => token.player,
            show: (token) => <Player id={token.player}>{token.player}</Player>,
          },
          { name: "Made", of: (token) => token.created, show: (token) => when(token.created) },
          { name: "Last used", of: (token) => token.used, show: (token) => when(token.used) },
        ]}
        more={(token) => (
          <p className="admin-acts">
            <Act what="dropToken" text={token.id} sure="Revoke this token?" then={again} ghost>
              Revoke it
            </Act>
          </p>
        )}
        empty="No token was made yet."
      />
    </Panel>
  );
}

type Punishment = Asked["punishments"][number];
type Found = Asked["player"][number];

const KINDS = { ban: "Banned", shadow: "Shadow banned" };
// days, then no end and a date typed by the admin
const ENDS = [
  ["1 day", 1],
  ["3 days", 3],
  ["7 days", 7],
  ["30 days", 30],
  ["90 days", 90],
  ["1 year", 365],
  ["Permanent", "permanent"],
  ["Until…", "date"],
] as const;
type End = (typeof ENDS)[number][1];

const PUNISHMENT: Column<Punishment>[] = [
  {
    name: "Kind",
    of: (p) => `${KINDS[p.kind]}${p.no_sync ? ", no sync" : ""}${p.devices ? ", devices" : ""}`,
  },
  { name: "From", of: (p) => p.created, show: (p) => when(p.created) },
  {
    name: "Until",
    of: (p) => p.expires,
    show: (p) => (permanent(p) ? "Permanent" : when(p.expires)),
  },
  { name: "By", of: (p) => (p.by ? tag(p.by) : "") },
  { name: "Told", of: (p) => p.told ?? 0, show: (p) => when(p.told ?? 0) },
  { name: "State", of: (p) => p.state },
  { name: "Reason", of: (p) => p.message },
];

function Punish({ player, then }: { player: Found; then: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const running = player.punishments.find(({ state }) => state === "active");
  return (
    <section className="admin-punish">
      <div className="admin-punish-head">
        <h4>Punishment</h4>
        <button type="button" className="btn btn-ghost" onClick={() => dialog.current?.showModal()}>
          {running ? "Punish again" : "Punish"}
        </button>
      </div>
      <PunishDialog dialog={dialog} player={player} running={!!running} then={then} />
      {running && (
        <div className="admin-running">
          <p>
            <strong>
              {KINDS[running.kind]}{" "}
              {permanent(running) ? "permanently" : `until ${when(running.expires)}`}
            </strong>
            {running.by && <span className="meta"> by {tag(running.by)}</span>}
            <br />
            {running.message || <span className="meta">No reason given</span>}
          </p>
          <Act
            what="lift"
            text={String(running.id)}
            sure={`Lift this punishment of ${tag(player)}?`}
            then={then}
            ghost
          >
            Lift it
          </Act>
        </div>
      )}
      {player.punishments.length > 0 && (
        <Table first={5} rows={player.punishments} columns={PUNISHMENT} />
      )}
      {player.hardware.map((device) => (
        <p key={device.id} className="admin-acts">
          <span>
            Device {device.id.slice(0, 8)}, seen {ago(device.seen)}
          </span>
          {device.tool && (
            <span className="warning">
              ran {device.tool} {ago(device.tooled!)}
            </span>
          )}
          {device.others.length > 0 && <span>also used by</span>}
          {device.others.map((other) => (
            <Player key={other.id} id={other.id}>
              {tag(other)}
            </Player>
          ))}
        </p>
      ))}
    </section>
  );
}

function PunishDialog({
  dialog,
  player,
  running,
  then,
}: {
  dialog: React.RefObject<HTMLDialogElement | null>;
  player: Found;
  running: boolean;
  then: () => void;
}) {
  const [kind, setKind] = useState<PunishmentKind>("ban");
  const [end, setEnd] = useState<End>(7);
  const [date, setDate] = useState("");
  const [message, setMessage] = useState("");
  const [noSync, setNoSync] = useState(false);
  const [devices, setDevices] = useState(false);
  const [said, setSaid] = useState("");
  const verb = kind === "ban" ? "Ban" : "Shadow ban";
  const punish = async () => {
    // null is permanent, a typed date is read in the admin's own time zone
    const until =
      end === "permanent"
        ? null
        : end === "date"
          ? new Date(date).getTime()
          : Date.now() + end * DAY;
    const response = await fetch("/api/admin/punish", {
      method: "POST",
      body: JSON.stringify({ id: player.id, kind, until, message, noSync, devices }),
    });
    if (!response.ok) return setSaid(`Refused with ${response.status}`);
    setSaid("");
    dialog.current?.close();
    then();
  };
  const heading = `punish-${player.id}`;
  return (
    <dialog ref={dialog} closedby="any" aria-labelledby={heading} className="admin-punish-dialog">
      <DialogHead id={heading} title={`Punish ${tag(player)}`} close="Close" />
      <form
        className="admin-punish-form"
        onSubmit={(event) => {
          event.preventDefault();
          void punish().catch((error: Error) => setSaid(error.message));
        }}
      >
        <Group label="Kind">
          {(["ban", "shadow"] as const).map((each) => (
            <button
              key={each}
              type="button"
              className="seg-option"
              aria-pressed={kind === each}
              onClick={() => setKind(each)}
            >
              {each === "ban" ? "Ban" : "Shadow ban"}
            </button>
          ))}
        </Group>
        <Group label="Ends">
          {ENDS.map(([label, value]) => (
            <button
              key={value}
              type="button"
              className="seg-option"
              aria-pressed={end === value}
              onClick={() => setEnd(value)}
            >
              {label}
            </button>
          ))}
        </Group>
        {end === "date" && (
          <input
            className="field"
            type="datetime-local"
            required
            min={new Date(Date.now() - new Date().getTimezoneOffset() * 60_000)
              .toISOString()
              .slice(0, 16)}
            value={date}
            onChange={(event) => setDate(event.target.value)}
            aria-label="Ends on"
          />
        )}
        <input
          className="field"
          maxLength={500}
          value={message}
          onChange={(event) => setMessage(event.target.value)}
          aria-label="Reason"
          placeholder="Reason, shown to the player and on a ban's public page"
        />
        {/* biome-ignore lint/a11y/noLabelWithoutControl: the Switch inside is a button, a label passes its clicks to it */}
        <label className="switch-field">
          Stop their sync
          <Switch checked={noSync} label="Stop their sync" onChange={setNoSync} />
        </label>
        {/* biome-ignore lint/a11y/noLabelWithoutControl: as above */}
        <label className="switch-field">
          Block their devices
          <Switch checked={devices} label="Block their devices" onChange={setDevices} />
        </label>
        {running && <p className="meta">It replaces the punishment running now.</p>}
        <Failed error={said} />
        <div className="dialog-actions">
          <button type="submit" className="btn">
            {verb}
          </button>
        </div>
      </form>
    </dialog>
  );
}

function Punishments() {
  const { data = [], error, again } = useAdmin("punishments");
  return (
    <Panel title="Punishments">
      <Failed error={error} />
      <Table
        rows={data}
        first={15}
        id={(p) => String(p.id)}
        columns={[
          {
            name: "Player",
            of: (p) => tag(p.player),
            show: (p) => <Player id={p.player.id}>{tag(p.player)}</Player>,
          },
          ...PUNISHMENT,
        ]}
        more={(p) =>
          p.state === "active" && (
            <p className="admin-acts">
              <Act
                what="lift"
                text={String(p.id)}
                sure={`Lift this punishment of ${tag(p.player)}?`}
                then={again}
                ghost
              >
                Lift it
              </Act>
            </p>
          )
        }
        empty="Nobody was punished."
      />
    </Panel>
  );
}

// converts between database times (ms) and log times
function Times() {
  const [typed, setTyped] = useState("");
  const time = /^\d+$/.test(typed.trim()) ? Number(typed) : Date.parse(typed);
  return (
    <>
      <input
        className="field admin-time"
        value={typed}
        onChange={(event) => setTyped(event.target.value)}
        aria-label="A time in ms or as a date"
        placeholder="1795469207808 or 2026-11-28T10:00Z"
      />
      {!Number.isNaN(time) && typed && (
        <p className="admin-acts">
          <span>{time} ms</span>
          <span>{new Date(time).toISOString()}</span>
          <span>{when(time)} here</span>
        </p>
      )}
    </>
  );
}

export function ToolsTab() {
  const { find = "", replay = "", status, game, player } = route.useSearch();
  const offered = useAdmin("offered");
  const tags = offered.data?.players.map(tag);
  const replays = useAdmin(
    "replays",
    String(new URLSearchParams({ status: status ?? "", game: game ?? "", player: player ?? "" })),
  );
  const unverified = (offered.data?.games ?? []).filter((each) => each.unverified > 0);
  return (
    <>
      <Panel title="Find a Player">
        <Ask name="find" label="Player" placeholder="Name, Name#0042 or id" offers={tags} />
        {find && <FoundPlayers typed={find} />}
      </Panel>
      <Panel title="Replays">
        <div className="admin-filters">
          <Pick name="status" label="Judged" options={Object.keys(STATUSES)} />
          <Pick
            name="game"
            label="Game version"
            options={(offered.data?.games ?? []).map((each) => String(each.game))}
          />
          <Ask
            name="player"
            label="Player"
            placeholder="Anyone, or a name, Name#0042 or id"
            offers={tags}
          />
        </div>
        <Failed error={replays.error} />
        <Table
          rows={replays.data ?? []}
          first={15}
          columns={REPLAYS}
          empty="No replay like this."
        />
      </Panel>
      <DeadLetters />
      <FanCharts />
      <Tokens />
      <Punishments />
      <Panel title="Find a Replay">
        <Ask name="replay" label="Replay" placeholder="sha256 or its page’s address" />
        {replay && <FoundReplay typed={replay} />}
      </Panel>
      <div className="admin-cols">
        <Panel title="Judge Again">
          <p className="meta">
            After a fix of the judge, the worker judges every unverified replay of a game version
            again. Verified ones already count and aren’t touched.
          </p>
          {unverified.length === 0 && <p className="meta">No replay is unverified.</p>}
          <p className="admin-acts">
            {unverified.map((each) => (
              <Act
                key={each.game}
                what="judgeAll"
                text={String(each.game)}
                sure={`Judge the ${each.unverified} unverified replays of version ${each.game} again?`}
                then={() => {
                  offered.again();
                  replays.again();
                }}
              >
                {`The ${each.unverified} of version ${each.game}`}
              </Act>
            ))}
          </p>
        </Panel>
        <Panel title="Mod Catalog">
          <p className="meta">
            The worker reads every listed mod’s repository again, as it does each quarter of an
            hour.
          </p>
          <Act what="catalog">Read it again now</Act>
        </Panel>
        <Panel title="Times">
          <Times />
        </Panel>
      </div>
    </>
  );
}
