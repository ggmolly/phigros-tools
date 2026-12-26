import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useRef } from "react";
import { Arrow } from "../components/arrow";
import { Page } from "../components/chrome";
import { Outcome, Question } from "../components/question";
import { Rich, useT } from "../i18n";
import { headT, pageHead } from "../seo";

const DEVICES = ["android", "ios", "gone"] as const;
// taptap is false for a player its cloud didn't work for
type Answers = { device?: (typeof DEVICES)[number]; root?: boolean; taptap?: false };

export const Route = createFileRoute("/start")({
  // the answers are the address, so what a player is told can be linked
  validateSearch: (search): Answers => ({
    device: DEVICES.find((device) => device === search.device),
    root: typeof search.root === "boolean" ? search.root : undefined,
    taptap: search.taptap === false ? false : undefined,
  }),
  head: ({ match }) => {
    const { locale, t } = headT(match);
    return pageHead({
      title: t.pppPage.bring,
      description: t.start.description,
      path: "/start",
      locale,
    });
  },
  component: StartPage,
});

function StartPage() {
  const t = useT();
  const s = t.start;
  const { device, root, taptap } = Route.useSearch();
  // root only changes what an Android device can do: Phigros++ copies the save of Phigros there
  const asksRoot = device === "android";
  // TapTap's cloud only answers the game on iOS
  const by =
    asksRoot && root ? "root" : device === "ios" && taptap !== false ? "taptap" : "rebuild";
  const answered = device && (!asksRoot || root !== undefined);
  // an answer brings what follows it: the next question or the outcome takes the focus the answered tile had
  const form = useRef<HTMLElement>(null);
  const loaded = useRef(false);
  // biome-ignore lint/correctness/useExhaustiveDependencies: the answers are what moves the focus
  useEffect(() => {
    if (loaded.current) form.current?.querySelector<HTMLElement>("h2")?.focus();
    loaded.current = true;
  }, [device, root, taptap]);
  return (
    <Page className="ppp-page">
      <section className="panel start" ref={form}>
        <h1 className="panel-title">{t.pppPage.bring}</h1>
        <p className="meta">
          {s.description}{" "}
          <Link to="/cloud-save" className="text-link">
            {t.cloudSave.title}
          </Link>
        </p>
        <div className="start-flow">
          <Question
            to="/start"
            title={s.device}
            answer={device && s[device]}
            options={DEVICES.map((option) => ({
              icon: option,
              label: s[option],
              search: { device: option },
            }))}
            back={{}}
          />
          {asksRoot && (
            <Question
              to="/start"
              title={s.root}
              answer={root === undefined ? undefined : root ? s.rooted : s.unrooted}
              options={[
                { icon: "rooted", label: s.rooted, search: { device, root: true } },
                { icon: "unrooted", label: s.unrooted, search: { device, root: false } },
              ]}
              back={{ device }}
            />
          )}
          {answered && (
            <Outcome
              by={by}
              focusable
              title={s[`${by}Title`]}
              note={
                by === "rebuild" ? (
                  s.declared
                ) : (
                  <Link
                    to="/start"
                    search={by === "root" ? { device, root: false } : { device, taptap: false }}
                    resetScroll={false}
                    className="text-link"
                  >
                    {s.fallback}
                  </Link>
                )
              }
            >
              <p className="meta">
                <Rich
                  text={by === "rebuild" ? s[`${device}Text`] : s[`${by}Text`]}
                  href={device === "ios" ? "/phigrospp?device=ios" : undefined}
                />
              </p>
            </Outcome>
          )}
        </div>
      </section>
      <section className="ppp-cases start-cases">
        <div className="panel">
          <div>
            <h2>{s.other}</h2>
            <p className="meta">
              <Rich text={s.otherText} />
            </p>
          </div>
          <Link to="/" className="btn btn-ghost">
            {t.ppp.signInTitle} <Arrow />
          </Link>
        </div>
      </section>
    </Page>
  );
}
