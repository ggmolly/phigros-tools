import { createFileRoute, notFound } from "@tanstack/react-router";
import { Tabs } from "judgeline";
import { getAdmin } from "../admin";
import { DiscordTab } from "../components/admin/discord";
import { ErrorsTab } from "../components/admin/errors";
import { GameTab } from "../components/admin/game";
import { LiveTab } from "../components/admin/live";
import { LogsTab } from "../components/admin/logs";
import { PlayersTab } from "../components/admin/players";
import { RequestsTab } from "../components/admin/requests";
import { Search, TABS } from "../components/admin/shared";
import { ToolsTab } from "../components/admin/tools";
import { TrafficTab } from "../components/admin/traffic";
import { Page } from "../components/chrome";
import { ToTab } from "../components/links";

// english only: translations are sent to every visitor, and this page has a handful of readers

export const Route = createFileRoute("/admin")({
  validateSearch: Search,
  loader: async () => {
    const state = await getAdmin();
    if (!state) throw notFound();
    return state;
  },
  head: () => ({
    meta: [{ title: "Admin" }, { name: "robots", content: "noindex" }],
  }),
  component: Admin,
});

function Admin() {
  const { tab = "traffic" } = Route.useSearch();
  const state = Route.useLoaderData();
  return (
    <Page className="flex flex-col gap-4">
      <Tabs aria-label="Sections" className="mx-2 self-start max-md:mx-4.5">
        {TABS.map((id) => (
          <ToTab
            key={id}
            to="/admin"
            search={{ tab: id }}
            className="capitalize max-md:my-0 max-md:min-h-11 max-md:px-4 max-md:text-base"
            current={id === tab}
          >
            {id}
          </ToTab>
        ))}
      </Tabs>
      {tab === "traffic" && <TrafficTab />}
      {tab === "players" && <PlayersTab />}
      {tab === "game" && <GameTab />}
      {tab === "discord" && <DiscordTab />}
      {tab === "requests" && <RequestsTab />}
      {tab === "errors" && <ErrorsTab />}
      {tab === "logs" && <LogsTab />}
      {tab === "live" && <LiveTab first={state} />}
      {tab === "tools" && <ToolsTab />}
    </Page>
  );
}
