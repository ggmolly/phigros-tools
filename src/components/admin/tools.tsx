import {
  Alert,
  Button,
  Dialog,
  DialogActions,
  DialogClose,
  DialogHead,
  DialogTitle,
  DocumentLink,
  DocumentText,
  FieldLabel,
  HeaderTitle,
  Input,
  Segment,
  Segments,
  Setting,
  Switch,
} from "judgeline";
import { useState } from "react";
import type { Asked } from "../../admin";
import { FAN_SITES, fanSource, fanWorth } from "../../fancharts";
import { DAY, type PunishmentKind, permanent } from "../../punishments";
import { ROLES } from "../../roles";
import { SITE } from "../../site";
import { ToText } from "../links";
import { Note, RoleTags, Section } from "../primitives";
import { REPLAYS, STATUSES } from "./game";
import { FoundReplay } from "./replay";
import {
  Act,
  Acts,
  Ask,
  ago,
  Beside,
  type Column,
  Failed,
  Filters,
  Listing,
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
  Written,
  when,
} from "./shared";

const FOUND = "mt-3.5 grid grid-cols-1 gap-3 border-fill border-t pt-3.5";

function FoundPlayers({ typed }: { typed: string }) {
  const { data, error, again } = useAdmin("player", `q=${encodeURIComponent(typed)}`);
  return (
    <>
      <Failed error={error} />
      {data?.length === 0 && <Note>No player has this name or id.</Note>}
      {data?.map((player) => (
        <div key={player.id} className={FOUND}>
          <HeaderTitle level={3} className="flex flex-wrap items-center gap-2 text-xl">
            {tag(player)}
            <RoleTags roles={player.roles} />
            <Listing
              of={{
                unlisted: player.unlisted,
                punished: player.punishments.find(({ state }) => state === "active")?.kind ?? null,
              }}
            />
          </HeaderTitle>
          <Acts>
            <ToText to="/players/$id" params={{ id: player.id }}>
              Page
            </ToText>
            <ToText to="/admin" search={searching(`player:=${player.id}`)}>
              Logs
            </ToText>
            <ToText to="/admin" search={{ tab: "tools", player: player.id }}>
              Replays
            </ToText>
            <span className="flex min-w-0 gap-4.5 text-sm md:ms-auto">
              <span>id {player.id}</span>
              <span className="max-w-[18ch] truncate" title={player.key}>
                key {player.key}
              </span>
            </span>
          </Acts>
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
            label={`What ${tag(player)} did`}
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
          <Acts>
            <span>Roles</span>
            {ROLES.map((role) => {
              const held = player.roles.includes(role);
              return (
                <Act
                  key={role}
                  what="role"
                  text={JSON.stringify({ id: player.id, role, held: !held })}
                  sure={`${held ? "Take" : "Give"} the ${role} role ${held ? "from" : "to"} ${tag(player)}?`}
                  then={again}
                  ghost={held}
                >
                  {held ? `Remove ${role}` : `Make ${role}`}
                </Act>
              );
            })}
          </Acts>
          <Punish player={player} then={again} />
        </div>
      ))}
    </>
  );
}

function DeadLetters() {
  const { data, error, again } = useAdmin("dead");
  const letters = data ?? [];
  return (
    <Section title="Dead Letters" note={<>{letters.length} replays</>}>
      <Note className="mb-3">
        Replays the worker couldn’t judge wait here. A game update judges them again on its own.
      </Note>
      <Failed error={error} />
      <Table
        label="Dead letters"
        rows={letters}
        first={15}
        id={(letter) => letter.sha256}
        columns={[
          ...REPLAYS,
          { name: "Why", of: (letter) => letter.reason },
          { name: "Put aside", of: (letter) => letter.at, show: (letter) => when(letter.at) },
        ]}
        more={(letter) => (
          <Acts>
            <ToText to="/replays/$id" params={{ id: letter.sha256 }}>
              Watch
            </ToText>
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
          </Acts>
        )}
        empty="No replay waits here."
      />
      {letters.length > 0 && (
        <Acts className="mt-3">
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
        </Acts>
      )}
    </Section>
  );
}

function FanCharts() {
  const { data, error, again } = useAdmin("fans");
  const charts = data ?? [];
  return (
    <Section title="Fan Charts" note={<>{charts.length} charts</>}>
      <Note className="mb-3">
        A hidden chart’s leaderboard is neither listed nor shown. Its replays are still judged.
      </Note>
      <Failed error={error} />
      <Table
        label="Fan charts"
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
            <Acts>
              <ToText to="/leaderboard/fan/$id" params={{ id: chart.board }}>
                Leaderboard
              </ToText>
              {source && (
                <DocumentLink href={source} rel="noreferrer" target="_blank">
                  On its site
                </DocumentLink>
              )}
              <Act what={chart.hidden ? "showFan" : "hideFan"} text={chart.board} then={again}>
                {chart.hidden ? "Show it" : "Hide it"}
              </Act>
            </Acts>
          );
        }}
        empty="No fan chart has a replay yet."
      />
    </Section>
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
    <Section title="Agent Tokens" note={<>{tokens.length} tokens</>}>
      <Note className="mb-3">
        A token lets an agent read the roadmap, the errors and the logs, move an idea’s stage and
        mark errors through the MCP server at {SITE}/api/mcp, as the admin who made it, and opens
        nothing else.
      </Note>
      <form
        className="my-3 flex flex-wrap gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          void make(event.currentTarget).catch((error: Error) => setSaid(error.message));
        }}
      >
        <Input
          className="w-auto flex-[1_1_14rem]"
          name="name"
          required
          maxLength={32}
          aria-label="What the token is for"
          placeholder="What it’s for, as Claude Code on the laptop"
          autoComplete="off"
        />
        <Button type="submit">Make a token</Button>
      </form>
      <Failed error={error ?? said} />
      {made && (
        <div className="mb-3 grid grid-cols-1 gap-3">
          <Alert>
            This token is shown this once. The agent sends it with each request as this header.
          </Alert>
          <Written>Authorization: Bearer {made}</Written>
        </div>
      )}
      <Table
        label="Agent tokens"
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
          <Acts>
            <Act what="dropToken" text={token.id} sure="Revoke this token?" then={again} ghost>
              Revoke it
            </Act>
          </Acts>
        )}
        empty="No token was made yet."
      />
    </Section>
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
  const [open, setOpen] = useState(false);
  const running = player.punishments.find(({ state }) => state === "active");
  return (
    <section className={FOUND}>
      <div className="flex items-center justify-between gap-4">
        <HeaderTitle level={4} className="text-lg">
          Punishment
        </HeaderTitle>
        <Button look="glass" onClick={() => setOpen(true)}>
          {running ? "Punish again" : "Punish"}
        </Button>
      </div>
      <PunishDialog
        open={open}
        onClose={() => setOpen(false)}
        player={player}
        running={!!running}
        then={then}
      />
      {running && (
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border-banned border-s-3 bg-banned/12 px-4 py-3">
          <p className="flex-[1_1_20rem]">
            <strong className="font-medium">
              {KINDS[running.kind]}{" "}
              {permanent(running) ? "permanently" : `until ${when(running.expires)}`}
            </strong>
            {running.by && <span className="text-dim text-sm"> by {tag(running.by)}</span>}
            <br />
            {running.message || <span className="text-dim text-sm">No reason given</span>}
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
        <Table
          label={`Punishments of ${tag(player)}`}
          first={5}
          rows={player.punishments}
          columns={PUNISHMENT}
        />
      )}
      {player.hardware.map((device) => (
        <Acts key={device.id}>
          <span>
            Device {device.id.slice(0, 8)}, seen {ago(device.seen)}
          </span>
          {device.tool && (
            <span className="text-perfect">
              ran {device.tool} {ago(device.tooled!)}
            </span>
          )}
          {device.others.length > 0 && <span>also used by</span>}
          {device.others.map((other) => (
            <Player key={other.id} id={other.id}>
              {tag(other)}
            </Player>
          ))}
        </Acts>
      ))}
    </section>
  );
}

function PunishDialog({
  open,
  onClose,
  player,
  running,
  then,
}: {
  open: boolean;
  onClose: () => void;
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
    onClose();
    then();
  };
  return (
    <Dialog modal={open} onClose={onClose} closedby="any" className="w-176">
      <DialogHead>
        <DialogTitle>Punish {tag(player)}</DialogTitle>
        <DialogClose aria-label="Close" />
      </DialogHead>
      <form
        className="grid gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          void punish().catch((error: Error) => setSaid(error.message));
        }}
      >
        <Segments aria-label="Kind" className="*:flex-none">
          {(["ban", "shadow"] as const).map((each) => (
            <Segment key={each} checked={kind === each} onChange={() => setKind(each)}>
              {each === "ban" ? "Ban" : "Shadow ban"}
            </Segment>
          ))}
        </Segments>
        <Segments aria-label="Ends" className="gap-y-1.5 *:flex-none">
          {ENDS.map(([label, value]) => (
            <Segment key={value} checked={end === value} onChange={() => setEnd(value)}>
              {label}
            </Segment>
          ))}
        </Segments>
        {end === "date" && (
          <Input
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
        <Input
          maxLength={500}
          value={message}
          onChange={(event) => setMessage(event.target.value)}
          aria-label="Reason"
          placeholder="Reason, shown to the player and on a ban's public page"
        />
        <Setting>
          <FieldLabel>Stop their sync</FieldLabel>
          <Switch checked={noSync} onChange={() => setNoSync(!noSync)} />
        </Setting>
        <Setting>
          <FieldLabel>Block their devices</FieldLabel>
          <Switch checked={devices} onChange={() => setDevices(!devices)} />
        </Setting>
        {running && <Note>It replaces the punishment running now.</Note>}
        <Failed error={said} />
        <DialogActions>
          <Button type="submit">{verb}</Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}

function Punishments() {
  const { data = [], error, again } = useAdmin("punishments");
  return (
    <Section title="Punishments">
      <Failed error={error} />
      <Table
        label="Punishments"
        rows={data}
        first={15}
        id={(p) => String(p.id)}
        columns={[
          {
            name: "Player",
            of: (p) => tag(p.player),
            show: (p) => (
              <>
                <Player id={p.player.id}>{tag(p.player)}</Player>{" "}
                <RoleTags roles={p.player.roles} />
              </>
            ),
          },
          ...PUNISHMENT,
        ]}
        more={(p) =>
          p.state === "active" && (
            <Acts>
              <Act
                what="lift"
                text={String(p.id)}
                sure={`Lift this punishment of ${tag(p.player)}?`}
                then={again}
                ghost
              >
                Lift it
              </Act>
            </Acts>
          )
        }
        empty="Nobody was punished."
      />
    </Section>
  );
}

// converts between database times (ms) and log times
function Times() {
  const [typed, setTyped] = useState("");
  const time = /^\d+$/.test(typed.trim()) ? Number(typed) : Date.parse(typed);
  return (
    <>
      <Input
        value={typed}
        onChange={(event) => setTyped(event.target.value)}
        aria-label="A time in ms or as a date"
        placeholder="1795469207808 or 2026-11-28T10:00Z"
      />
      {!Number.isNaN(time) && typed && (
        <Acts className="mt-3">
          <span>{time} ms</span>
          <span>{new Date(time).toISOString()}</span>
          <span>{when(time)} here</span>
        </Acts>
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
      <Section title="Find a Player">
        <Ask name="find" label="Player" placeholder="Name, Name#0042 or id" offers={tags} />
        {find && <FoundPlayers typed={find} />}
      </Section>
      <Section title="Replays">
        <div className="mb-3">
          <Filters>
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
          </Filters>
        </div>
        <Failed error={replays.error} />
        <Table
          label="Replays"
          rows={replays.data ?? []}
          first={15}
          columns={REPLAYS}
          empty="No replay like this."
        />
      </Section>
      <DeadLetters />
      <FanCharts />
      <Tokens />
      <Punishments />
      <Section title="Find a Replay">
        <Ask name="replay" label="Replay" placeholder="sha256 or its page’s address" />
        {replay && <FoundReplay typed={replay} />}
      </Section>
      <Beside>
        <Section title="Judge Again">
          <DocumentText className="mb-3">
            After a fix of the judge, the worker judges every unverified replay of a game version
            again. Verified ones already count and aren’t touched.
          </DocumentText>
          {unverified.length === 0 && <Note>No replay is unverified.</Note>}
          <Acts>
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
          </Acts>
        </Section>
        <Section title="Mod Catalog">
          <DocumentText className="mb-3">
            The worker reads every listed mod’s repository again, as it does each quarter of an
            hour.
          </DocumentText>
          <Act what="catalog">Read it again now</Act>
        </Section>
        <Section title="Times">
          <Times />
        </Section>
      </Beside>
    </>
  );
}
