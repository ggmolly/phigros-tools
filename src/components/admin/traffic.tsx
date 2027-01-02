import type { Asked } from "../../admin";
import { Columns, Fan, Heat, Parts, Steps, Trend } from "../plots";
import { Note, Section } from "../primitives";
import {
  Beside,
  Choice,
  type Column,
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

type Seen = Asked["traffic"]["pages"][number];
const regions = new Intl.DisplayNames(["en"], { type: "region" });
// values that aren't ISO country codes stay as the server wrote them
const country = (code: string) => (/^[A-Z]{2}$/.test(code) ? (regions.of(code) ?? code) : code);
const seen = (name: string, shown: (row: Seen) => string = (row) => row.name): Column<Seen>[] => [
  { name, of: shown, show: (row) => <span title={row.name}>{shown(row) || "none"}</span> },
  { name: "Views", of: (row) => row.views },
  { name: "Visitors", of: (row) => row.visitors },
];
const most = (rows: Seen[]) => [
  ...rows.slice(0, 5).map((row) => ({ name: row.name || "none", value: row.views })),
  ...(rows.length > 5
    ? [{ name: "Others", value: rows.slice(5).reduce((sum, row) => sum + row.views, 0) }]
    : []),
];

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
  // the server counts weeks in UTC from Sunday, the page shows them from Monday in local time
  const ahead = Math.round(-new Date().getTimezoneOffset() / 60);
  const seenAt = (weekday: number, hour: number) => {
    const utc = (weekday * 24 + hour - ahead + 168) % 168;
    const dow = (Math.floor(utc / 24) + 1) % 7;
    return data.hours.find((cell) => cell.dow === dow && cell.hour === utc % 24)?.views ?? 0;
  };
  return (
    <>
      <Filters>
        <Choice options={DAYS} chosen={days} name="days" label="Days" />
        {days > 90 && <Note>Pages are kept 90 days: only the days’ totals go further back.</Note>}
      </Filters>
      <Tiles>
        <Tile label="Visitors, a day each" of={visitors} better="more" />
        <Tile label="Pages seen" of={views} better="more" />
        <Tile label="Pages a visit" value={(views.now / Math.max(1, visitors.now)).toFixed(1)} />
        <Tile label="Visits of one page" value={percent(alone, visits)} />
        <Tile label="Seen by bots" of={bots} />
      </Tiles>
      <Section title="Visitors and Pages a Day">
        <Trend
          series={[
            { name: "Visitors", values: shown.map((day) => day.visitors) },
            { name: "Pages seen", values: shown.map((day) => day.views) },
          ]}
          at={(index) => dated(shown[index]!.day)}
          label={`Visitors and pages seen a day over ${days} days`}
        />
      </Section>
      <Beside>
        <Section title="On the Way to Phigros++">
          <Steps steps={data.ways.phigrospp} unit="visitors" />
          {data.downloads != null && (
            <Note className="mt-3.5">
              The installer was downloaded {data.downloads.toLocaleString("en")} times since its
              first release.
            </Note>
          )}
        </Section>
        <Section title="Bringing a Save Over">
          <Steps steps={data.ways.save} unit="visitors" />
        </Section>
      </Beside>
      <Beside className="xl:grid-cols-[2fr_1fr]">
        <Section title="When Pages Are Seen">
          <Heat count={seenAt} unit="pages" />
        </Section>
        <Section title="Pages a Visit">
          <Columns
            series={[{ name: "visits", values: data.depth.map((row) => row.visits) }]}
            at={(index) => (data.depth[index]!.pages < 10 ? `${data.depth[index]!.pages}` : "10+")}
            label="How many visits saw each number of pages"
            names
          />
        </Section>
      </Beside>
      <Beside>
        <Section title="Pages">
          <Table label="Pages" columns={seen("Page")} rows={data.pages} first={12} fit />
        </Section>
        <Section title="After the Home Page">
          <Fan
            from="Home page"
            label="Where visitors went after the home page"
            rows={data.after.map((row) => ({
              name: row.name || "Left the site",
              value: row.views,
              faint: !row.name,
            }))}
          />
        </Section>
      </Beside>
      <Beside>
        <Section title="Entry Pages">
          <Table
            label="Entry pages"
            fit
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
        </Section>
        <Section title="Referrers">
          <Table label="Referrers" columns={seen("From")} rows={data.referrers} first={10} fit />
        </Section>
        <Section title="Countries">
          <Table
            label="Countries"
            fit
            columns={seen("Country", (row) => country(row.name))}
            rows={data.countries}
            first={10}
          />
        </Section>
      </Beside>
      <Beside>
        <Section title="Browsers">
          <Parts parts={most(data.browsers)} label="Pages seen by browser" />
        </Section>
        <Section title="Devices">
          <Parts parts={most(data.devices)} label="Pages seen by device" />
        </Section>
        <Section title="Bots">
          <Table label="Bots" columns={seen("Bot")} rows={data.bots} first={8} fit />
        </Section>
      </Beside>
    </>
  );
}
