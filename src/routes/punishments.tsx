import { createFileRoute } from "@tanstack/react-router";
import { Empty, LongTable, Plate, TableCell, TableRow, Tabs } from "judgeline";
import * as v from "valibot";
import { Page, PageHead } from "../components/chrome";
import { ToTab } from "../components/links";
import { PlayerTag } from "../components/plays";
import { By, Count, Scroll, Section, TableHead } from "../components/primitives";
import { useFormat, useT } from "../i18n";
import { useLiveData } from "../live";
import { getPunishments, PLACES, PUNISHMENTS_PATH, permanent } from "../punishments";
import { headT, pageHead } from "../seo";
import { topics } from "../topics";

export const Route = createFileRoute("/punishments")({
  validateSearch: v.object({ on: v.fallback(v.optional(v.picklist(PLACES)), undefined) }),
  loader: () => getPunishments(),
  head: ({ match }) => {
    const { locale, t } = headT(match);
    // players are named, as on their own unindexed pages
    return pageHead({
      title: t.punishments.title,
      description: t.punishments.description,
      path: "/punishments",
      locale,
      noindex: true,
    });
  },
  component: Punishments,
});

function Punishments() {
  const t = useT();
  const format = useFormat();
  const { on } = Route.useSearch();
  const all = useLiveData(
    { path: PUNISHMENTS_PATH, topics: [topics.ranking, topics.punishments] },
    Route.useLoaderData() ?? [],
  );
  const shown = on ? all.filter((punishment) => punishment.on === on) : all;
  const names = { game: t.punishments.game, discord: "Discord" };
  return (
    <Page>
      <PageHead
        title={t.punishments.title}
        intro={
          <>
            {on !== "discord" && <span className="block">{t.punishments.intro}</span>}
            {on !== "game" && <span className="block">{t.punishments.discordIntro}</span>}
          </>
        }
      />
      <Tabs aria-label={t.punishments.title} className="mx-2 mb-5 w-fit">
        {[undefined, ...PLACES].map((place) => (
          <ToTab
            key={place ?? "all"}
            to="/punishments"
            search={{ on: place }}
            replace
            resetScroll={false}
            current={place === on}
            className="max-sm:px-4"
          >
            <span>
              {place ? names[place] : t.common.all}
              <Count>
                {place ? all.filter((punishment) => punishment.on === place).length : all.length}
              </Count>
            </span>
          </ToTab>
        ))}
      </Tabs>
      <Section>
        {shown.length ? (
          <Scroll aria-label={t.punishments.title}>
            <LongTable className="min-w-3xl">
              <TableHead
                names={[
                  t.punishments.user,
                  t.punishments.kind,
                  t.punishments.why,
                  t.punishments.given,
                  t.punishments.ends,
                  t.punishments.status,
                ]}
              />
              <tbody>
                {shown.map((punishment) => (
                  <TableRow key={`${punishment.on} ${punishment.id}`}>
                    <TableCell
                      className={
                        punishment.state === "active"
                          ? "[&_a]:line-through [&_img]:grayscale"
                          : undefined
                      }
                    >
                      {punishment.on === "game" ? (
                        <PlayerTag player={punishment.player} />
                      ) : (
                        <By by={punishment} />
                      )}
                    </TableCell>
                    <TableCell>
                      {punishment.kind === "ban" ? t.punishments.ban : t.punishments.timeout}
                    </TableCell>
                    <TableCell className="min-w-72 py-2">
                      {punishment.message || t.punishments.noReason}
                    </TableCell>
                    <TableCell>{format.date(punishment.created)}</TableCell>
                    <TableCell>
                      {permanent(punishment)
                        ? t.punishments.permanent
                        : format.date(punishment.expires)}
                    </TableCell>
                    <TableCell>
                      <Plate
                        className={punishment.state === "active" ? "plate-banned" : "plate-line"}
                      >
                        {t.punishments.state[punishment.state]}
                      </Plate>
                    </TableCell>
                  </TableRow>
                ))}
              </tbody>
            </LongTable>
          </Scroll>
        ) : (
          <Empty>{t.punishments.empty}</Empty>
        )}
      </Section>
    </Page>
  );
}
