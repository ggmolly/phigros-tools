import { Link } from "@tanstack/react-router";
import {
  ArrowRight,
  Bar,
  Button,
  Card,
  CardBody,
  CardMedia,
  Cards,
  Cover,
  cx,
  Header,
  HeaderLine,
  HeaderTitle,
  List,
  ListItem,
  Plate,
} from "judgeline";
import { useEffect } from "react";
import { catalogSongs } from "../catalog";
import { gameFile } from "../game";
import { useFormat, useT } from "../i18n";
import type { Firsts } from "../plays";
import type { Release } from "../releases";
import { useSave } from "../save-context";
import { ToButton, ToCard, ToMore, ToText } from "./links";
import { ModMedia } from "./mods";
import { ChartName, Watch } from "./player";
import { PlayerTag } from "./plays";
import { Section, score7 } from "./primitives";

// the picture behind an entry of the menu: on phones the entries are stacked and nothing leans
function MenuArt({ song, open }: { song?: string; open?: boolean }) {
  return (
    <Cover
      aria-hidden="true"
      className={cx(
        "absolute inset-0 -z-1 bg-glass shadow-xl max-md:transform-none max-md:*:transform-none",
        open
          ? "after:absolute after:inset-0 after:ms-0 after:w-full after:bg-linear-to-b after:from-black/55 after:to-35% after:to-clear"
          : "ring-white transition-shadow group-hover:ring-2 group-focus-visible:ring-2",
      )}
    >
      {song && (
        <img
          key={song}
          src={gameFile(`/covers/${song}.avif`)}
          alt=""
          fetchPriority={open ? "high" : undefined}
          className={open ? undefined : "scale-105 blur-[0.375rem] brightness-45"}
        />
      )}
    </Cover>
  );
}

// an entry leans by an eighth of its height on each side, which what it holds keeps free
export function MainMenu({ songs }: { songs: string[] }) {
  const { setChartKey, openSignIn } = useSave();
  const t = useT();
  useEffect(() => {
    if (songs[0]) setChartKey(`${songs[0]}:`);
  }, [songs, setChartKey]);
  return (
    <>
      {/* biome-ignore lint/a11y/useSemanticElements: what it groups is no form */}
      <div
        role="group"
        aria-label={t.menu.label}
        className="mt-3 flex gap-3 [--high:clamp(16.25rem,min(100svh-var(--topbar)-8rem,62vw),37.5rem)] max-md:flex-col md:gap-5.5 md:px-[calc(var(--high)/8)] md:pt-4.5 md:pb-5"
      >
        <section
          aria-labelledby="empty-heading"
          className="@container relative isolate flex min-h-110 min-w-0 animate-rise flex-col p-5 md:min-h-(--high) md:flex-1 md:px-8.5 md:py-6.5"
        >
          <MenuArt song={songs[0]} open />
          <h1
            id="empty-heading"
            className="md:ms-[calc(var(--high)/8)] font-medium text-[clamp(2.6rem,5.46vw,4.55rem)] leading-[1.1] text-shadow-[0_2px_0.25rem_rgb(0_0_0/0.5),0_0_1.5rem_rgb(0_0_0/0.7)] @min-[40rem]:text-end"
          >
            Phigros
            <Plate className="ms-[0.3em] plate-white min-h-0 min-w-0 px-[0.42em] align-[0.95em] font-bold text-[0.4em] text-ink text-shadow-none leading-normal">
              ++
            </Plate>
          </h1>
          <Bar className="mt-auto plate-panel gap-5 p-2.5 max-md:before:transform-none @max-[40rem]:flex-wrap md:me-[calc(var(--high)/8)] md:px-12 @min-[40rem]:ps-7 @min-[40rem]:pe-5">
            <p className="max-w-136 flex-1 text-dim @max-[40rem]:basis-full">
              {t.pppPage.description}
            </p>
            <div className="ms-auto flex flex-wrap items-center justify-end gap-3 @max-[40rem]:w-full">
              <Button look="glass" className="plate-line" onClick={() => openSignIn.current?.()}>
                {t.ppp.signIn}
              </Button>
              <ToButton
                to="/phigrospp"
                className="min-h-15 whitespace-nowrap px-8 font-medium text-[1.375rem] tracking-[0.08em] max-md:px-5 @max-[40rem]:flex-1"
              >
                {t.ppp.get}
                <ArrowRight className="size-6" />
              </ToButton>
            </div>
          </Bar>
        </section>
        <Link
          to="/charts"
          className="group relative isolate min-h-19 animate-rise stagger outline-none md:basis-[clamp(4rem,9vw,8.5rem)]"
        >
          <MenuArt song={songs[1]} />
          <span className="slanted absolute inset-0 flex flex-col items-center justify-end gap-1.5 px-2 py-5.5 max-md:transform-none max-md:flex-row max-md:items-baseline max-md:justify-start max-md:gap-3 max-md:p-5">
            <span className="whitespace-nowrap font-light text-[clamp(1.875rem,3.4vw,3rem)] leading-none md:rotate-180 md:[writing-mode:vertical-rl]">
              {t.tabs.charts}
            </span>
            <span className="whitespace-nowrap text-dim text-xs">
              {t.menu.songs(catalogSongs.length)}
            </span>
          </span>
        </Link>
      </div>
      <p className="mt-3.5 px-2.5 md:text-end">
        <ToText to="/phigrospp" search={{ step: "save" }} className="text-white hover:text-glow">
          {t.start.cta}
        </ToText>
      </p>
    </>
  );
}

const FIRST =
  "grid animate-slide-in stagger grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3.5 gap-y-1 px-3 py-2.5 md:grid-cols-[minmax(0,1fr)_minmax(0,1.75fr)_5.2em_6.8em_6rem] md:px-4";

export function LatestFirsts({ firsts, rooms }: Firsts) {
  const t = useT();
  const format = useFormat();
  if (!firsts.length && !rooms) return null;
  return (
    <Section className="mt-9">
      <List className="transform-none!">
        {firsts.map((first) => (
          <ListItem key={`${first.date}:${first.player.id}`} className={FIRST}>
            <PlayerTag player={first.player} />
            <span className="flex min-w-0 flex-wrap items-center gap-x-1.5 max-md:row-start-2 [&_a]:min-w-0">
              <span className="text-dim">{t.profile.achieved(format.number(1))}</span>
              <ChartName chart={first} />
            </span>
            <span className="max-md:hidden">{score7(first.score)}</span>
            <span className="text-dim max-md:hidden">{format.date(first.date)}</span>
            <span className="justify-self-end max-md:col-start-2 max-md:row-span-2 max-md:row-start-1">
              <Watch replay={first.replay} />
            </span>
          </ListItem>
        ))}
      </List>
      {rooms > 0 && (
        <p className="mt-3.5">
          <ToText to="/rooms">{t.home.openRooms(rooms)}</ToText>
        </p>
      )}
    </Section>
  );
}

// a feature whose release note the site doesn't have yet stays plain text
export function Features({ notes }: { notes: Release[] }) {
  const t = useT();
  return (
    <section className="mt-9" aria-labelledby="adds-heading">
      <Header className="mb-4.5 flex-wrap px-1">
        <HeaderTitle id="adds-heading" className="font-light text-4xl">
          {t.home.adds}
        </HeaderTitle>
        <HeaderLine className="max-sm:hidden" />
        <ToMore to="/releases">{t.releasesPage.title}</ToMore>
      </Header>
      <Cards>
        {Object.entries(t.home.features).map(([slug, { title, text }]) => {
          const shown = notes.find((note) => note.slug === slug)?.shown;
          return (
            <li key={slug}>
              <Card className="animate-rise">
                {shown && (
                  <CardMedia>
                    <ModMedia {...shown} folder="/releases/" slanted />
                  </CardMedia>
                )}
                <CardBody>
                  <h3 className="text-2xl leading-tight">
                    <ToCard to="/releases/$slug" params={{ slug }}>
                      {title}
                    </ToCard>
                  </h3>
                  <p>{text}</p>
                </CardBody>
              </Card>
            </li>
          );
        })}
      </Cards>
    </section>
  );
}
