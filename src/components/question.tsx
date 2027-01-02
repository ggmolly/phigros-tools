import { createLink } from "@tanstack/react-router";
import { ArrowRight, ButtonLink, HeaderTitle } from "judgeline";
import type { ComponentProps, ReactNode } from "react";
import { Rich, useT } from "../i18n";
import { ToButton } from "./links";

const PHONE = "M21 5h22v38H21z";
const BOTH = "M42 10V6H4v28h32M36 10h22v36H36z";
const ICONS = {
  android: `${BOTH}M43.6 41v2.4l-2.4-1.2zM48.2 42.2a1.2 1.2 0 1 1-2.4 0 1.2 1.2 0 0 1 2.4 0M50.4 41h2.4v2.4h-2.4zM46.5 14.5h1M15 31h10M22.5 9.5h1`,
  ios: `${BOTH}M44 15h6M43 43h8M15 31h10`,
  gone: PHONE,
  fresh: `${PHONE}M32 17v14M25 24h14`,
  rooted: `${PHONE}M30 16.5l-1.5 15M36 16.5l-1.5 15M26 21h12.5M25.5 27H38`,
  unrooted: `${PHONE}M26.5 23h11v9.5h-11zM28.5 23v-3.5a3.5 3.5 0 0 1 7 0V23`,
};

export const DEVICES = ["android", "ios"] as const;
export const SAVES = [...DEVICES, "gone"] as const;

// what the player said on /phigrospp, kept in its address: where they'll play and where their save is
export type Answers = {
  device?: (typeof DEVICES)[number];
  // a step further than the device's own, which is installing
  step?: "save" | "sync";
  from?: (typeof SAVES)[number];
  // root access on Android, a jailbreak on iOS: of the device to install on, or of the one with the save
  root?: boolean;
  // false for a player TapTap's cloud didn't work for
  taptap?: false;
  // the game links the iOS patch of its Updates channel
  channel?: "beta";
};
type Option = { icon: keyof typeof ICONS; label: string; search: Answers };

/** The button that ends a step. */
export const Go = createLink(({ children, ...props }: ComponentProps<"a">) => (
  <ButtonLink
    {...props}
    className="mx-1.5 min-h-12 px-7.5 font-medium text-lg max-md:flex-1 max-md:px-5 max-md:text-base"
  >
    {children}
    <ArrowRight className="size-5 shrink-0" />
  </ButtonLink>
));

/** A part of a step under its title, which takes the focus when an answer brings it. */
export function Part({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="min-w-0 flex-[1_0_100%]">
      <HeaderTitle tabIndex={-1} className="mb-1.5 outline-none">
        {title}
      </HeaderTitle>
      {children}
    </div>
  );
}

/** What's under a step: a note, then the way to the next one. */
export function Next({ note, children }: { note: ReactNode; children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-4">
      <p className="max-w-248 flex-[1_1_20rem] text-dim">{note}</p>
      {children}
    </div>
  );
}

// without a way back, the answer opens the next step
export function Question({
  title,
  answer,
  options,
  back,
}: {
  title: string;
  answer?: string;
  options: Option[];
  back?: Answers;
}) {
  const t = useT();
  if (answer)
    return (
      <ToButton
        to="/phigrospp"
        search={back}
        activeOptions={{ exact: true }}
        resetScroll={false}
        look="glass"
        className="group ms-1.5 gap-4.5 py-1.5 max-md:px-5 text-start"
      >
        <span>
          {answer}
          <small className="block text-dim group-hover:text-ink">{title}</small>
        </span>
        <span className="text-dim text-sm underline underline-offset-3 group-hover:text-ink">
          {t.start.change}
        </span>
      </ToButton>
    );
  return (
    <Part title={title}>
      {/* the tiles lean, so their row keeps the slant's travel free on both sides: an eighth of their height */}
      <div className="mt-3.5 grid gap-2.5 px-[calc(var(--tile)/8)] [--tile:4.75rem] md:auto-cols-fr md:grid-flow-col md:gap-4.5 md:[--tile:clamp(11rem,34svh,16rem)]">
        {options.map(({ icon, label, search }) => (
          <ToButton
            key={icon}
            to="/phigrospp"
            search={search}
            resetScroll={!back}
            look="glass"
            className="plate-glass min-h-(--tile) animate-rise stagger justify-start gap-4.5 px-5 py-2 text-balance text-lg leading-tight before:shadow-xl hover:before:shadow-glow focus-visible:plate-white focus-visible:text-ink max-md:text-start md:flex-col md:gap-5 md:pt-[calc(var(--tile)/7)] md:text-[1.375rem]"
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 64 48"
              className="h-12 shrink-0 fill-none stroke-[1.5] stroke-current md:h-[calc(var(--tile)*0.48)]"
              strokeDasharray={icon === "gone" ? "7 6" : undefined}
            >
              <path d={ICONS[icon]} />
            </svg>
            {label}
          </ToButton>
        ))}
      </div>
    </Part>
  );
}

export function Outcome({
  title,
  steps,
  note,
  next,
  children,
}: {
  title: string;
  steps: string[];
  note: ReactNode;
  next: ReactNode;
  children: ReactNode;
}) {
  return (
    <Part title={title}>
      <div className="grid max-w-184 gap-2.5 text-dim [&_strong]:text-white">{children}</div>
      <ol className="my-4.5 grid grid-cols-[repeat(auto-fit,minmax(min(15rem,100%),1fr))] gap-3 md:gap-4.5">
        {steps.map((step, index) => (
          <li
            key={step}
            className="flex animate-slide-in stagger gap-4 bg-black/35 px-4 py-3 md:block md:px-5 md:pt-3.5 md:pb-4.5"
          >
            <span className="block font-light text-3xl leading-none md:mb-1.5 md:text-4xl">
              {index + 1}
            </span>
            <p>
              <Rich text={step} />
            </p>
          </li>
        ))}
      </ol>
      <Next note={note}>{next}</Next>
    </Part>
  );
}
