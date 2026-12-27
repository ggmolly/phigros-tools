import { Link } from "@tanstack/react-router";
import type { CSSProperties, ReactNode } from "react";
import { Rich, useLocale, useT } from "../i18n";
import type { Media } from "../mods";
import { localeUrl } from "../seo";
import { Arrow } from "./arrow";
import { ModMedia } from "./mods";
import { Patcher } from "./patcher";
import { QrCode } from "./qr";
import { type Answers, DEVICES, Outcome, Question, SAVES } from "./question";

const INSTALLER =
  "https://github.com/ggmolly/PhigrosPlusPlus-Installer/releases/latest/download/phigrospp-installer.apk";
const SOURCE = "https://github.com/ggmolly/PhigrosPlusPlus";
const SIDESTORE = "https://docs.sidestore.io/docs/installation/prerequisites";
const STEPS = ["device", "install", "save", "sync"] as const;
export type Step = (typeof STEPS)[number];
const NAMES = { android: "Android", ios: "iPhone, iPad" };

function Go({ search, children }: { search: Answers; children: ReactNode }) {
  return (
    <Link to="/phigrospp" search={search} className="btn start-go">
      {children} <Arrow />
    </Link>
  );
}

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
    <nav
      className="timeline"
      aria-label={t.ppp.get}
      style={{ "--at": `${((at + 1) / STEPS.length) * 100}%` } as CSSProperties}
    >
      <ol>
        {STEPS.map((name, index) => {
          const label = (
            <span>
              {t.start.steps[name]}
              {name === "device" && device && <small>{NAMES[device]}</small>}
            </span>
          );
          return (
            <li key={name}>
              {links[name] && index !== at ? (
                <Link to="/phigrospp" search={links[name]} activeOptions={{ exact: true }}>
                  {label}
                </Link>
              ) : (
                <div aria-current={index === at ? "step" : undefined}>{label}</div>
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
      <p className="ppp-lead">
        {t.pppPage.description}{" "}
        <Link className="text-link" to="/releases">
          {t.releasesPage.title}
        </Link>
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

export function Install({ device, channel }: Answers) {
  const t = useT();
  const locale = useLocale();
  const p = t.pppPage;
  const android = device === "android";
  const steps: Doing[] = android
    ? [
        { text: p.install1 },
        {
          text: p.install2,
          // the installer runs on the phone: a computer's screen gets this page's address to scan
          under: (
            <div className="ppp-get">
              <a className="btn" href={INSTALLER}>
                {p.download}
              </a>
              <p className="ppp-scan meta">
                <QrCode text={`${localeUrl("/phigrospp", locale)}?device=android`} />
                {p.scan}
              </p>
            </div>
          ),
        },
        { text: p.install3 },
        { text: p.install4 },
      ]
    : [
        { text: p.ios1 },
        { text: p.ios2, under: <Patcher beta={channel === "beta"} /> },
        { text: p.ios3, href: SIDESTORE },
        { text: p.ios4 },
      ];
  return (
    <div className="start-question">
      <h2 tabIndex={-1}>{android ? p.install : p.iosTitle}</h2>
      {android && <p className="meta">{p.downloadNote}</p>}
      <ol className="ppp-steps">
        {steps.map(({ text, href, under }) => (
          <li key={text}>
            <p>
              <Rich text={text} href={href} />
            </p>
            {under}
          </li>
        ))}
      </ol>
      <div className="start-next">
        <p className="meta">
          <Rich text={android ? p.installNote : p.iosNote} />
          {!android && (
            <>
              {" "}
              <Rich text={p.iosBuild} href={`${SOURCE}/wiki/Development`} />{" "}
              <a className="text-link" href={SOURCE} target="_blank" rel="noopener noreferrer">
                {p.source}
              </a>
            </>
          )}
        </p>
        <Go search={{ device, step: "save" }}>{t.start.cta}</Go>
      </div>
    </div>
  );
}

export function Save({ device, from, root, taptap }: Answers) {
  const s = useT().start;
  const here = { device, step: "save" } as const;
  // root only changes what an Android device can do: Phigros++ copies the save of Phigros there
  const asksRoot = from === "android";
  const answered = from && (!asksRoot || root !== undefined);
  const by = asksRoot && root ? "root" : from === "gone" || taptap === false ? "rebuild" : "taptap";
  const steps = {
    // played elsewhere than on the rooted device, Phigros++ goes on both
    root: device === "ios" ? [s.root1, s.root2, s.root3, s.root4] : [s.root2],
    taptap: [s.taptap1, s.taptap2],
    rebuild: [s.rebuild1, s.rebuild2, s.rebuild3],
  }[by];
  return (
    <div className="start-flow">
      <Question
        title={s.device}
        answer={from && s[from]}
        options={[
          ...SAVES.map((from) => ({ icon: from, label: s[from], search: { ...here, from } })),
          { icon: "fresh", label: s.fresh, search: { device, step: "sync" } },
        ]}
        back={here}
      />
      {asksRoot && (
        <Question
          title={s.root}
          answer={root === undefined ? undefined : root ? s.rooted : s.unrooted}
          options={[
            { icon: "rooted", label: s.rooted, search: { ...here, from, root: true } },
            { icon: "unrooted", label: s.unrooted, search: { ...here, from, root: false } },
          ]}
          back={{ ...here, from }}
        />
      )}
      {answered && (
        <Outcome
          title={s[`${by}Title`]}
          steps={steps}
          note={
            by === "rebuild" ? (
              s.declared
            ) : (
              <Link
                to="/phigrospp"
                search={{ ...here, from, root: asksRoot ? false : undefined, taptap: false }}
                resetScroll={false}
                className="text-link"
              >
                {s.fallback}
              </Link>
            )
          }
          next={
            by === "rebuild" ? (
              <Link to="/rebuild" className="btn start-go">
                {s.rebuild} <Arrow />
              </Link>
            ) : (
              <Go search={{ device, step: "sync" }}>{s.next}</Go>
            )
          }
        >
          <p className="meta">
            <Rich
              text={by === "rebuild" ? s[`${from}Text`] : s[`${by}Text`]}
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
    <div className="start-sync">
      <div className="start-question">
        <h2 tabIndex={-1}>{t.start.syncTitle}</h2>
        <p className="meta">
          <Rich text={t.pppPage.sync} />
        </p>
        <Link to="/" className="btn start-go">
          {t.ppp.signInTitle} <Arrow />
        </Link>
      </div>
      {media && <ModMedia {...media} folder="/releases/" />}
    </div>
  );
}

// how a player who has Phigros++ already gets their profile on one more device
export function OtherDevice() {
  const s = useT().start;
  return (
    <section className="ppp-cases start-cases">
      <div className="panel">
        <div>
          <h2>{s.other}</h2>
          <p className="meta">
            <Rich text={s.otherText} />
          </p>
        </div>
      </div>
    </section>
  );
}
