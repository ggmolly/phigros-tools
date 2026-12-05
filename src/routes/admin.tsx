import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { getAdmin } from "../admin";
import { ErrorsTab } from "../components/admin/errors";
import { GameTab } from "../components/admin/game";
import { LiveTab } from "../components/admin/live";
import { LogsTab } from "../components/admin/logs";
import { PlayersTab } from "../components/admin/players";
import { RequestsTab } from "../components/admin/requests";
import { Search, TABS } from "../components/admin/shared";
import { ToolsTab } from "../components/admin/tools";
import { TrafficTab } from "../components/admin/traffic";
import { SiteHeader } from "../components/chrome";
import styles from "../styles/admin.css?url";

/*
 * What the admins see of the site (server/admin.ts), a tab each in components/admin: the pages seen, who plays and
 * what they play, the requests and how they went, the errors to look at, the logs to search, what the server holds
 * right now, and the tools to look a player or a replay up. Each number comes with the time before it where there is
 * one: the database keeps every player and play, the pages seen are kept 90 days and their days' totals for good, and
 * the logs 90 days, with a line of what the server holds every minute. It's in English only: the languages' messages
 * are sent to every visitor, and this page has a handful of readers.
 */

export const Route = createFileRoute("/admin")({
  validateSearch: Search,
  loader: async () => {
    const state = await getAdmin();
    if (!state) throw notFound();
    return state;
  },
  head: () => ({
    meta: [{ title: "Admin" }, { name: "robots", content: "noindex" }],
    links: [{ rel: "stylesheet", href: styles }],
  }),
  component: Admin,
});

function Admin() {
  const { tab = "traffic" } = Route.useSearch();
  const state = Route.useLoaderData();
  return (
    <>
      <SiteHeader />
      <main className="app-shell admin">
        <nav className="seg" aria-label="Sections">
          {TABS.map((id) => (
            <Link
              key={id}
              to="/admin"
              search={{ tab: id }}
              className="seg-option admin-tab"
              aria-current={id === tab ? "page" : undefined}
            >
              {id}
            </Link>
          ))}
        </nav>
        {tab === "traffic" && <TrafficTab />}
        {tab === "players" && <PlayersTab />}
        {tab === "game" && <GameTab />}
        {tab === "requests" && <RequestsTab />}
        {tab === "errors" && <ErrorsTab />}
        {tab === "logs" && <LogsTab />}
        {tab === "live" && <LiveTab first={state} />}
        {tab === "tools" && <ToolsTab />}
      </main>
    </>
  );
}
