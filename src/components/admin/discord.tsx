import type { Asked } from "../../admin";
import { Ring, Shares, Trend } from "../plots";
import { Note, Section } from "../primitives";
import {
  Beside,
  Choice,
  DAYS,
  dated,
  Failed,
  Filters,
  halves,
  percent,
  route,
  Table,
  Tile,
  Tiles,
  useAdmin,
} from "./shared";

type Command = Asked["discord"]["commands"][number];
type Named = { name: string; n: number };

// what the bot answered instead of a card or a text (outcome in server/interactions/index.ts)
const OUTCOMES: Record<string, string> = {
  card: "Drew a card",
  text: "Answered in text",
  slow: "Too many at once",
  failed: "Failed",
  needLink: "Not linked, named nobody",
  noPlayer: "No such player",
  noSong: "No such song",
  noChart: "No such chart",
  noReplay: "No replay",
  noPlays: "Nothing to show",
  noRooms: "No room open",
  noTips: "No tips",
  notLinked: "Unlinked while not linked",
  serverOnly: "Server only, used elsewhere",
};
const PLACES: Record<string, string> = {
  server: "A server",
  dm: "The bot's DM",
  group: "A group DM",
};
const INSTALLS: Record<string, string> = { server: "The server", user: "The user" };
const LINKED: Record<string, string> = { true: "Linked", false: "Not linked" };

const ring = (rows: Named[], names: Record<string, string>) =>
  rows.map((row) => ({ name: names[row.name] ?? row.name, value: row.n }));

const COMMANDS = [
  { name: "Command", of: (row: Command) => row.name, show: (row: Command) => `/${row.name}` },
  { name: "Uses", of: (row: Command) => row.uses },
  { name: "People", of: (row: Command) => row.users },
  {
    name: "No answer",
    of: (row: Command) => row.refused / row.uses,
    show: (row: Command) => percent(row.refused, row.uses),
  },
  { name: "Failed", of: (row: Command) => row.failed },
  {
    name: "Drawn in",
    of: (row: Command) => row.took ?? 0,
    show: (row: Command) => (row.took == null ? "" : `${(row.took / 1000).toFixed(1)} s`),
  },
];

export function DiscordTab() {
  const { days = 30 } = route.useSearch();
  const { data, error } = useAdmin("discord", `days=${days}`);
  if (!data) return <Failed error={error} />;
  const uses = halves(data.days, (day) => day.uses);
  const users = halves(data.days, (day) => day.users);
  const servers = halves(data.days, (day) => day.servers);
  const failed = halves(data.days, (day) => day.failed);
  const shown = data.days.slice(data.days.length / 2);
  const total = data.outcomes.reduce((sum, row) => sum + row.n, 0);
  const unlinked = data.outcomes.find((row) => row.name === "needLink")?.n ?? 0;
  return (
    <>
      <Filters>
        <Choice options={DAYS} chosen={days} name="days" label="Days" />
        {days > 90 && <Note>Commands are kept 90 days.</Note>}
      </Filters>
      <Tiles>
        <Tile label="Commands" of={uses} better="more" />
        <Tile label="People, a day each" of={users} better="more" />
        <Tile label="Servers, a day each" of={servers} better="more" />
        <Tile label="Linked profiles" value={data.profiles} />
        <Tile label="Servers with a linked member" value={data.servers} />
        <Tile label="Stopped for not being linked" value={percent(unlinked, total)} />
        <Tile label="Failed" of={failed} better="less" />
      </Tiles>
      <Section title="Commands and People a Day">
        <Trend
          series={[
            { name: "Commands", values: shown.map((day) => day.uses) },
            { name: "People", values: shown.map((day) => day.users) },
          ]}
          at={(index) => dated(shown[index]!.day)}
          label={`Commands and people a day over ${days} days`}
        />
      </Section>
      <Beside>
        <Section title="Commands">
          <Table label="Commands" columns={COMMANDS} rows={data.commands} first={15} />
        </Section>
        <Section title="What the Bot Answered">
          <Shares
            whole={total}
            rows={data.outcomes.map((row): [string, number] => [
              OUTCOMES[row.name] ?? row.name,
              row.n,
            ])}
          />
        </Section>
      </Beside>
      <Beside>
        <Section title="Where">
          <Ring
            parts={ring(data.places, PLACES)}
            label="Commands by where they were used"
            unit="commands"
          />
        </Section>
        <Section title="Installed By">
          <Ring
            parts={ring(data.installs, INSTALLS)}
            label="Commands by who installed the bot"
            unit="commands"
          />
        </Section>
        <Section title="Linked">
          <Ring
            parts={ring(data.linked, LINKED)}
            label="Commands by whether the asker was linked"
            unit="commands"
          />
        </Section>
      </Beside>
    </>
  );
}
