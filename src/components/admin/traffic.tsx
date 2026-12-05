import type { Asked } from "../../admin";
import { Columns, Fan, Heat, Parts, Steps, Trend } from "../plots";
import {
  Choice,
  type Column,
  DAYS,
  dated,
  Failed,
  halves,
  Panel,
  percent,
  route,
  Table,
  Tile,
  Tiles,
  useAdmin,
} from "./shared";

type Seen = Asked["traffic"]["pages"][number];
const regions = new Intl.DisplayNames(["en"], { type: "region" });
// a country by its name, or as the server knows it when it's no country's code
const country = (code: string) => (/^[A-Z]{2}$/.test(code) ? (regions.of(code) ?? code) : code);
const seen = (name: string, shown: (row: Seen) => string = (row) => row.name): Column<Seen>[] => [
  { name, of: shown, show: (row) => <span title={row.name}>{shown(row) || "none"}</span> },
  { name: "Views", of: (row) => row.views },
  { name: "Visitors", of: (row) => row.visitors },
];
// the few values a page is mostly seen with, the rest together
const most = (rows: Seen[]) => [
  ...rows.slice(0, 5).map((row) => ({ name: row.name || "none", value: row.views })),
  ...(rows.length > 5
    ? [{ name: "Others", value: rows.slice(5).reduce((sum, row) => sum + row.views, 0) }]
    : []),
];

/** The pages seen: how many and by how many against the days before, the ways to Phigros++, when, what and from where. */
export function TrafficTab() {
  const { days = 30 } = route.useSearch();
  const { data, error } = useAdmin("traffic", `days=${days}`);
  if (!data) return <Failed error={error} />;
  const visitors = halves(data.days, (day) => day.visitors);
  const views = halves(data.days, (day) => day.views);
  const bots = halves(data.days, (day) => day.bot_views);
  const shown = data.days.slice(data.days.length / 2);
  const visits = data.depth.reduce((sum, row) => sum + row.visits, 0);
  const alone = data.depth.find((row) => row.pages === 1)?.visits ?? 0;
  // the server counts a week in utc from sunday, the page shows it from monday in the reader's own time
  const ahead = Math.round(-new Date().getTimezoneOffset() / 60);
  const seenAt = (weekday: number, hour: number) => {
    const utc = (weekday * 24 + hour - ahead + 168) % 168;
    const dow = (Math.floor(utc / 24) + 1) % 7;
    return data.hours.find((cell) => cell.dow === dow && cell.hour === utc % 24)?.views ?? 0;
  };
  return (
    <>
      <div className="admin-filters">
        <Choice options={DAYS} chosen={days} name="days" label="Days" />
        {days > 90 && (
          <p className="meta">Pages are kept 90 days: only the days’ totals go further back.</p>
        )}
      </div>
      <Tiles>
        <Tile
          label="Visitors, a day each"
          value={visitors.now}
          change={[visitors.now, visitors.was]}
          better="more"
          trend={visitors.trend}
        />
        <Tile
          label="Pages seen"
          value={views.now}
          change={[views.now, views.was]}
          better="more"
          trend={views.trend}
        />
        <Tile label="Pages a visit" value={(views.now / Math.max(1, visitors.now)).toFixed(1)} />
        <Tile label="Visits of one page" value={percent(alone, visits)} />
        <Tile
          label="Seen by bots"
          value={bots.now}
          change={[bots.now, bots.was]}
          trend={bots.trend}
        />
      </Tiles>
      <Panel title="Visitors and Pages a Day">
        <Trend
          series={[
            { name: "Visitors", values: shown.map((day) => day.visitors) },
            { name: "Pages seen", values: shown.map((day) => day.views) },
          ]}
          at={(index) => dated(shown[index]!.day)}
          label={`Visitors and pages seen a day over ${days} days`}
        />
      </Panel>
      <div className="admin-cols">
        <Panel title="On the Way to Phigros++">
          <Steps steps={data.ways.phigrospp} unit="visitors" />
          {data.downloads != null && (
            <p className="meta">
              The installer was downloaded {data.downloads.toLocaleString("en")} times since its
              first release.
            </p>
          )}
        </Panel>
        <Panel title="Bringing a Save Over">
          <Steps steps={data.ways.save} unit="visitors" />
        </Panel>
      </div>
      <div className="admin-cols wide-first">
        <Panel title="When Pages Are Seen">
          <Heat count={seenAt} unit="pages" />
        </Panel>
        <Panel title="Pages a Visit">
          <Columns
            series={[{ name: "visits", values: data.depth.map((row) => row.visits) }]}
            at={(index) => (data.depth[index]!.pages < 10 ? `${data.depth[index]!.pages}` : "10+")}
            label="How many visits saw each number of pages"
            names
          />
        </Panel>
      </div>
      <div className="admin-cols tops">
        <Panel title="Pages">
          <Table columns={seen("Page")} rows={data.pages} first={12} />
        </Panel>
        <Panel title="After the Home Page">
          <Fan
            from="Home page"
            label="Where visitors went after the home page"
            rows={data.after.map((row) => ({
              name: row.name || "Left the site",
              value: row.views,
              faint: !row.name,
            }))}
          />
        </Panel>
      </div>
      <div className="admin-cols tops">
        <Panel title="Entry Pages">
          <Table
            columns={[
              { name: "Page", of: (row) => row.name },
              { name: "Visits", of: (row) => row.visits },
              {
                name: "Left after it",
                of: (row) => row.alone / row.visits,
                show: (row) => percent(row.alone, row.visits),
              },
            ]}
            rows={data.entries}
            first={10}
          />
        </Panel>
        <Panel title="Referrers">
          <Table columns={seen("From")} rows={data.referrers} first={10} />
        </Panel>
        <Panel title="Countries">
          <Table
            columns={seen("Country", (row) => country(row.name))}
            rows={data.countries}
            first={10}
          />
        </Panel>
      </div>
      <div className="admin-cols tops">
        <Panel title="Browsers">
          <Parts parts={most(data.browsers)} label="Pages seen by browser" />
        </Panel>
        <Panel title="Devices">
          <Parts parts={most(data.devices)} label="Pages seen by device" />
        </Panel>
        <Panel title="Bots">
          <Table columns={seen("Bot")} rows={data.bots} first={8} />
        </Panel>
      </div>
    </>
  );
}
