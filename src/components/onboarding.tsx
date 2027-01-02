import { Link } from "@tanstack/react-router";
import { ButtonLink, DocumentLink } from "judgeline";
import type { ReactNode } from "react";
import { Rich, useLocale, useT } from "../i18n";
import type { Media } from "../mods";
import { localeUrl } from "../seo";
import { ToText } from "./links";
import { ModMedia } from "./mods";
import { Patcher } from "./patcher";
import { Section } from "./primitives";
import { QrCode } from "./qr";
import { type Answers, DEVICES, Go, Next, Outcome, Part, Question, SAVES } from "./question";

const INSTALLER =
  "https://github.com/ggmolly/PhigrosPlusPlus-Installer/releases/latest/download/phigrospp-installer.apk";
const APT = "https://apt.phigros.tools";
const SOURCE = "https://github.com/ggmolly/PhigrosPlusPlus";
const SIDESTORE = "https://docs.sidestore.io/docs/installation/prerequisites";
const STEPS = ["device", "install", "save", "sync"] as const;
export type Step = (typeof STEPS)[number];
const NAMES = { android: "Android", ios: "iPhone, iPad" };

// an answered question is a button, in a row with the next one answered
const FLOW = "flex flex-wrap gap-x-4 gap-y-5.5";
const STEP =
  "block px-1 py-2.5 text-dim text-sm current:font-medium current:text-white max-md:text-center md:px-7 md:pt-3 md:pb-3.5 md:text-lg";

// every step is a link, for players who come back for one. installing depends on the device
export function Timeline({
  step,
  device,
  channel,
}: { step: Step } & Pick<Answers, "device" | "channel">) {
  const t = useT();
  const at = STEPS.indexOf(step);
  const links: Record<Step, Answers | undefined> = {
    device: {},
    install: device && { device, channel },
    save: { device, step: "save" },
    sync: { device, step: "sync" },
  };
  return (
    <nav className="overflow-clip bg-black/35" aria-label={t.ppp.get}>
      {/* fills as the song's progress does at the top of the game's screen */}
      <div
        className="h-1.5 border-white border-r-4 bg-white/40 transition-[translate] duration-600 ease-enter"
        style={{ translate: `${((at + 1) / STEPS.length - 1) * 100}%` }}
      />
      <ol className="grid auto-cols-fr grid-flow-col">
        {STEPS.map((name, index) => {
          const label = (
            <span>
              {t.start.steps[name]}
              {name === "device" && device && (
                <small className="ms-3 max-md:hidden">{NAMES[device]}</small>
              )}
            </span>
          );
          return (
            <li key={name}>
              {links[name] && index !== at ? (
                <Link
                  to="/phigrospp"
                  search={links[name]}
                  activeOptions={{ exact: true }}
                  className={`${STEP} -outline-offset-3 hover:text-glow`}
                >
                  {label}
                </Link>
              ) : (
                <div aria-current={index === at ? "step" : undefined} className={STEP}>
                  {label}
                </div>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

export function Device() {
  const t = useT();
  return (
    <>
      <p className="mt-3 mb-5.5 max-w-[60ch] text-lg">
        {t.pppPage.description} <ToText to="/releases">{t.releasesPage.title}</ToText>
      </p>
      <Question
        title={t.pppPage.platform}
        options={DEVICES.map((device) => ({
          icon: device,
          label: t.start[device],
          search: { device },
        }))}
      />
    </>
  );
}

// a step's bold words link to its href, and what helps doing it stands under it
type Doing = { text: string; href?: string; under?: ReactNode };

export function Install({ device, channel, root }: Answers) {
  const t = useT();
  const locale = useLocale();
  const p = t.pppPage;
  const android = device === "android";
  // iOS without a jailbreak has no installer, the browser patches the game
  const patches = !android && !root;
  // an installer runs on the phone: a computer's screen gets this page's address to scan
  const get = (href: string, label: string, page: string) => (
    <div className="flex flex-wrap items-center gap-x-9 gap-y-3 ps-1.5">
      <ButtonLink href={href}>{label}</ButtonLink>
      <p className="hidden items-center gap-4 text-dim pointer-fine:flex">
        <QrCode text={`${localeUrl("/phigrospp", locale)}?${page}`} className="w-28 shrink-0" />
        {p.scan}
      </p>
    </div>
  );
  const steps: Doing[] = android
    ? [
        { text: p.install1 },
        { text: p.install2, under: get(INSTALLER, p.download, "device=android") },
        { text: p.install3 },
        { text: p.install4 },
      ]
    : root
      ? [
          { text: p.jail1 },
          { text: p.jail2, under: get(APT, "apt.phigros.tools", "device=ios&root=true") },
          { text: p.jail3 },
        ]
      : [
          { text: p.ios1 },
          { text: p.ios2, under: <Patcher beta={channel === "beta"} /> },
          { text: p.ios3, href: SIDESTORE },
          { text: p.ios4 },
        ];
  return (
    <div className={FLOW}>
      {!android && <Rooted on="ios" root={root} here={{ device, channel }} />}
      {(android || root !== undefined) && (
        <Part title={patches ? p.iosTitle : p.install}>
          {!patches && <p className="text-dim">{android ? p.downloadNote : p.jailNote}</p>}
          <ol className="mt-3.5 mb-4.5 grid gap-2">
            {steps.map(({ text, href, under }, index) => (
              <li
                key={text}
                className="grid animate-slide-in stagger grid-cols-[1.5rem_minmax(0,1fr)] gap-x-3 gap-y-4 bg-black/35 px-4 py-3.5 md:grid-cols-[2rem_minmax(0,1fr)] md:gap-x-4 md:px-5"
              >
                <span className="font-light text-3xl leading-none">{index + 1}</span>
                <p className="max-w-208 pt-0.5">
                  <Rich text={text} href={href} />
                </p>
                {under && <div className="col-start-2 max-md:col-span-full">{under}</div>}
              </li>
            ))}
          </ol>
          <Next
            note={
              <>
                <Rich text={patches ? p.iosNote : p.installNote} />
                {patches && (
                  <>
                    {" "}
                    <Rich text={p.iosBuild} href={`${SOURCE}/wiki/Development`} />{" "}
                    <DocumentLink href={SOURCE} target="_blank" rel="noopener noreferrer">
                      {p.source}
                    </DocumentLink>
                  </>
                )}
              </>
            }
          >
            <Go to="/phigrospp" search={{ device, step: "save" }}>
              {t.start.cta}
            </Go>
          </Next>
        </Part>
      )}
    </div>
  );
}

// whether Phigros++ gets what the system keeps from other apps: root on Android, a jailbreak on iOS
function Rooted({ on, root, here }: { on: "android" | "ios"; root?: boolean; here: Answers }) {
  const s = useT().start;
  const [title, yes] = on === "ios" ? [s.jailbreak, s.jailbroken] : [s.root, s.rooted];
  return (
    <Question
      title={title}
      answer={root === undefined ? undefined : root ? yes : s.unrooted}
      options={[
        { icon: "rooted", label: yes, search: { ...here, root: true } },
        { icon: "unrooted", label: s.unrooted, search: { ...here, root: false } },
      ]}
      back={here}
    />
  );
}

export function Save({ device, from, root, taptap }: Answers) {
  const s = useT().start;
  const here = { device, step: "save" } as const;
  // with root or a jailbreak, Phigros++ copies the save of Phigros
  const kept = from === "gone" ? undefined : from;
  const answered = from && (!kept || root !== undefined);
  const by = kept && root ? "root" : from === "gone" || taptap === false ? "rebuild" : "taptap";
  const copy = from === "ios" ? s.jailCopy : s.root2;
  const steps = {
    // played elsewhere than on the device with the save, Phigros++ goes on both
    root: device && device !== from ? [s.root1, copy, s.root3, s.root4] : [copy],
    taptap: [s.taptap1, s.taptap2],
    rebuild: [s.rebuild1, s.rebuild2, s.rebuild3],
  }[by];
  return (
    <div className={FLOW}>
      <Question
        title={s.device}
        answer={from && s[from]}
        options={[
          ...SAVES.map((from) => ({ icon: from, label: s[from], search: { ...here, from } })),
          { icon: "fresh", label: s.fresh, search: { device, step: "sync" } },
        ]}
        back={here}
      />
      {kept && <Rooted on={kept} root={root} here={{ ...here, from }} />}
      {answered && (
        <Outcome
          title={s[`${by}Title`]}
          steps={steps}
          note={
            by === "rebuild" ? (
              s.declared
            ) : (
              <ToText
                to="/phigrospp"
                search={{ ...here, from, root: kept && false, taptap: false }}
                resetScroll={false}
              >
                {s.fallback}
              </ToText>
            )
          }
          next={
            by === "rebuild" ? (
              <Go to="/rebuild">{s.rebuild}</Go>
            ) : (
              <Go to="/phigrospp" search={{ device, step: "sync" }}>
                {s.next}
              </Go>
            )
          }
        >
          <p>
            <Rich
              text={
                by === "rebuild"
                  ? s[`${from}Text`]
                  : by === "root" && from === "ios"
                    ? s.jailText
                    : s[`${by}Text`]
              }
              href={from === "ios" ? "/phigrospp?device=ios" : undefined}
            />
          </p>
        </Outcome>
      )}
    </div>
  );
}

export function Sync({ media }: { media?: Media }) {
  const t = useT();
  return (
    <div className="grid grid-cols-[repeat(auto-fit,minmax(min(20rem,100%),1fr))] items-center gap-x-9 gap-y-5.5">
      <Part title={t.start.syncTitle}>
        <p className="max-w-184 text-dim [&_strong]:text-white">
          <Rich text={t.pppPage.sync} />
        </p>
        <div className="mt-5.5 flex">
          <Go to="/">{t.ppp.signInTitle}</Go>
        </div>
      </Part>
      {media && <ModMedia {...media} folder="/releases/" />}
    </div>
  );
}

// how a player who has Phigros++ already gets their profile on one more device
export function OtherDevice() {
  const s = useT().start;
  return (
    <Section title={s.other}>
      <p className="max-w-248 text-dim [&_strong]:text-white">
        <Rich text={s.otherText} />
      </p>
    </Section>
  );
}
