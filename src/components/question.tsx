import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { Rich, useT } from "../i18n";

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
      <Link
        to="/phigrospp"
        search={back}
        activeOptions={{ exact: true }}
        resetScroll={false}
        className="btn btn-ghost start-answer"
      >
        <span>
          <strong>{answer}</strong>
          <small>{title}</small>
        </span>
        <u>{t.start.change}</u>
      </Link>
    );
  return (
    <div className="start-question">
      <h2 tabIndex={-1}>{title}</h2>
      <div className="start-tiles">
        {options.map(({ icon, label, search }) => (
          <Link
            key={icon}
            to="/phigrospp"
            search={search}
            resetScroll={!back}
            className="start-tile"
          >
            <svg aria-hidden="true" viewBox="0 0 64 48" data-icon={icon}>
              <path d={ICONS[icon]} />
            </svg>
            {label}
          </Link>
        ))}
      </div>
    </div>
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
    <div className="start-question">
      <h2 tabIndex={-1}>{title}</h2>
      {children}
      <ol className="guide-steps start-steps">
        {steps.map((step) => (
          <li key={step}>
            <Rich text={step} />
          </li>
        ))}
      </ol>
      <div className="start-next">
        <p className="meta">{note}</p>
        {next}
      </div>
    </div>
  );
}
