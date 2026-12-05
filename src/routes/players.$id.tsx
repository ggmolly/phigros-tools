import { createFileRoute, notFound, redirect, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { SiteHeader } from "../components/chrome";
import { FriendBar } from "../components/friends";
import { Card, RecentActivity, RecentPlays, TopPlays } from "../components/player";
import { useT } from "../i18n";
import { useLiveReload } from "../live";
import { CARDS, getProfile, tagOf } from "../plays";
import { useSave } from "../save-context";
import { headT, pageMeta, SITE } from "../seo";
import { topics } from "../topics";

// players' pages change with every upload and unlisted ones must stay out of search results, so none are indexed. their
// link previews show the player's card (server/card.tsx)
export const Route = createFileRoute("/players/$id")({
  // ?public shows a player their own page as everyone else sees it
  validateSearch: (search): { public?: true } =>
    search.public === undefined ? {} : { public: true },
  loaderDeps: ({ search }) => ({ public: search.public }),
  loader: async ({ params, parentMatchPromise, deps }) => {
    // a player opening their own page is sent to their Overview before it renders, as the effect below would do
    // while the page is still hydrating
    if (
      import.meta.env.SSR &&
      !deps.public &&
      (await parentMatchPromise).loaderData?.home?.id === params.id
    )
      throw redirect({ to: "/", replace: true });
    const profile = await getProfile({ data: params.id });
    if (!profile) throw notFound();
    return profile;
  },
  head: ({ params, loaderData: profile, match }) => {
    const { locale, t } = headT(match);
    if (!profile) return {};
    const { stats } = profile;
    const tag = tagOf(profile.player);
    const rks = `RKS ${profile.rks.toFixed(3)}`;
    return {
      meta: pageMeta({
        title: tag,
        description: [
          rks,
          profile.rank && `${t.profile.globalRank} #${profile.rank}`,
          `${t.common.cleared} ${stats.cleared} · FC ${stats.fc} · φ ${stats.phi}`,
          stats.accuracy !== null && `${t.profile.accuracy} ${stats.accuracy.toFixed(2)}%`,
          profile.intro,
        ]
          .filter(Boolean)
          .join(" · "),
        path: `/players/${params.id}`,
        locale,
        themeColor: profile.themeColor,
        image: {
          url: `${SITE}/og/player/${params.id}.jpg?rks=${profile.rks.toFixed(3)}`,
          ...CARDS.player,
          alt: `${tag}, ${rks}`,
        },
        noindex: true,
      }),
    };
  },
  component: PlayerPage,
});

function PlayerPage() {
  const profile = Route.useLoaderData();
  const { loaded, credential } = useSave();
  const navigate = useNavigate();
  useLiveReload([topics.player(profile.player.id), topics.ranking]);
  const t = useT();
  const asVisitor = Route.useSearch().public;
  const mine = loaded?.playerId === profile.player.id;
  // a player's own page is their Overview, with their save around it
  useEffect(() => {
    if (mine && !asVisitor) void navigate({ to: "/", replace: true });
  }, [mine, asVisitor, navigate]);
  return (
    <>
      <SiteHeader />
      <main className="app-shell">
        <Card profile={profile} />
        {credential && !mine && <FriendBar credential={credential} player={profile.player} />}
        {profile.top.length || profile.recent.items.length ? (
          <>
            <TopPlays profile={profile} />
            <RecentActivity profile={profile} />
            <RecentPlays profile={profile} />
          </>
        ) : (
          <p className="panel meta">{t.profile.neverPlayed}</p>
        )}
      </main>
    </>
  );
}
