import { createFileRoute, notFound, redirect, useNavigate } from "@tanstack/react-router";
import { Empty } from "judgeline";
import { useEffect } from "react";
import { Page } from "../components/chrome";
import { FavouritesPanel } from "../components/favourites";
import { FriendBar } from "../components/friends";
import { B30Image } from "../components/overview/b30-image";
import { Card, RecentActivity, RecentPlays, TopPlays } from "../components/player";
import { Section } from "../components/primitives";
import { useT } from "../i18n";
import { useLiveData } from "../live";
import { CARDS, getProfile, type PlayerProfile, profilePath, tagOf } from "../plays";
import { permanent } from "../punishments";
import { useSave } from "../save-context";
import { headT, pageMeta, SITE } from "../seo";
import { topics } from "../topics";

// players' pages change with every upload and unlisted ones must stay out of search results, so none are indexed. their
// link previews show the player's card (server/cards/)
export const Route = createFileRoute("/players/$id")({
  // ?public shows a player their own page as everyone else sees it
  validateSearch: (search): { public?: true } =>
    search.public === undefined ? {} : { public: true },
  loaderDeps: ({ search }) => ({ public: search.public }),
  remountDeps: ({ params }) => params,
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
    const ban = profile.punishment;
    return {
      meta: pageMeta({
        title: ban ? t.punishments.bannedTitle(tag) : tag,
        description: [
          ban &&
            `${t.punishments.banned(permanent(ban) ? null : new Date(ban.expires).toLocaleDateString(locale, { dateStyle: "medium", timeZone: "UTC" }))} ${ban.message ? t.punishments.reason(ban.message) : t.punishments.noReason}`,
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
          // a ban changes the address, so Discord fetches the card again
          url: `${SITE}/og/player/${params.id}.png?rks=${profile.rks.toFixed(3)}${ban ? `&banned=${ban.created}` : ""}`,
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
  const { id } = Route.useParams();
  const { account, credential } = useSave();
  const navigate = useNavigate();
  const profile = useLiveData(
    { path: profilePath(id), topics: [topics.player(id), topics.ranking] },
    Route.useLoaderData(),
    (raw: PlayerProfile, current) => ({ ...raw, themeColor: current.themeColor }),
  );
  const t = useT();
  const asVisitor = Route.useSearch().public;
  const mine = account === profile.player.id;
  // a player's own page is their Overview, with their save around it
  useEffect(() => {
    if (mine && !asVisitor) void navigate({ to: "/", replace: true });
  }, [mine, asVisitor, navigate]);
  return (
    <Page className="flex flex-col gap-4.5">
      <Card profile={profile}>
        <B30Image profile={profile} />
      </Card>
      {credential && !mine && <FriendBar credential={credential} player={profile.player} />}
      {profile.top.length || profile.recent.items.length ? (
        <>
          <TopPlays profile={profile} />
          <RecentActivity profile={profile} />
          <RecentPlays profile={profile} />
        </>
      ) : (
        <Section>
          <Empty>{t.profile.neverPlayed}</Empty>
        </Section>
      )}
      {!!profile.favourites?.length && (
        <FavouritesPanel player={profile.player.id} songs={profile.favourites} />
      )}
    </Page>
  );
}
