import { createFileRoute, useNavigate, useRouterState } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { catalogSongs } from "../catalog";
import { Features, LatestFirsts, MainMenu } from "../components/main-menu";
import { Overview } from "../components/overview";
import { useLiveReload } from "../live";
import { getFirsts, getProfile, type PlayerProfile } from "../plays";
import { getReleases } from "../releases";
import { useSave } from "../save-context";
import { headT, jsonLd, localeUrl, pageMeta, SITE_NAME } from "../seo";
import { topics } from "../topics";

export const Route = createFileRoute("/_tool/")({
  // the release notes whose covers show what Phigros++ adds, the latest ranks 1, and the menu's covers: picked here,
  // the server renders them so the browser fetches the page's largest image before the scripts run
  loader: async () => {
    const pick = () => catalogSongs[Math.floor(Math.random() * catalogSongs.length)]!.id;
    const [releases, firsts] = await Promise.all([getReleases(), getFirsts()]);
    return { ...releases, firsts, songs: [pick(), pick()] };
  },
  head: ({ match }) => {
    const { locale, t } = headT(match);
    return {
      meta: pageMeta({
        title: t.seo.siteTitle,
        description: t.seo.siteDescription,
        path: "/",
        locale,
      }),
      scripts: [
        jsonLd({
          "@type": "WebSite",
          name: SITE_NAME,
          alternateName: "phigros.tools",
          url: localeUrl("/", locale),
          inLanguage: locale,
          description: t.seo.siteDescription,
        }),
      ],
    };
  },
  component: OverviewRoute,
});

function OverviewRoute() {
  const { loaded, home } = useSave();
  const { notes, firsts, songs } = Route.useLoaderData();
  // the signed-in player's save is their public page too: the server rendered it with the page, and it's fetched
  // again when it changes
  const profileId = loaded?.playerId;
  const [fetched, setFetched] = useState<PlayerProfile>();
  const rendered = home?.id === profileId ? home?.profile : undefined;
  const fetch = () =>
    void getProfile({ data: profileId! }).then((found) => setFetched(found ?? undefined));
  // biome-ignore lint/correctness/useExhaustiveDependencies: fetches once per profile; fetch isn't wrapped in useCallback (the React Compiler handles memoisation).
  useEffect(() => {
    // the page renders without the bests (see home), which the Best list joins
    if (profileId) fetch();
  }, [profileId]);
  useLiveReload([profileId && topics.player(profileId), profileId && topics.ranking], fetch);
  const profile = (fetched?.player.id === profileId ? fetched : undefined) ?? rendered;
  const navigate = useNavigate();
  const masked = useRouterState({ select: (state) => !!state.location.maskedLocation });
  // false once a navigation away has started: this tab is still mounted then, and must not pull the address back
  const here = useRouterState({ select: (state) => state.location.pathname === "/" });
  // the address bar shows the profile's public url so it can be copied, and goes back to / once signed out. the router
  // skips a navigation to the same path and state, so the state names the profile
  useEffect(() => {
    if (here && !!profileId !== masked)
      void navigate({
        to: "/",
        replace: true,
        state: { profile: profileId },
        mask: profileId ? { to: "/players/$id", params: { id: profileId } } : undefined,
      });
  }, [profileId, masked, here, navigate]);
  return (
    <div className="tab-panel">
      {loaded ? (
        <Overview
          key={loaded.document.source.importedAt}
          document={loaded.document}
          profile={profile}
        />
      ) : (
        <>
          <MainMenu songs={songs} />
          <LatestFirsts {...firsts} />
          <Features notes={notes} />
        </>
      )}
    </div>
  );
}
