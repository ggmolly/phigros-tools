import { createFileRoute, Link } from "@tanstack/react-router";
import { Arrow } from "../components/arrow";
import { SiteHeader } from "../components/chrome";
import { Outcome } from "../components/question";
import { Rich, useT } from "../i18n";
import { headT, pageHead } from "../seo";

export const Route = createFileRoute("/cloud-save")({
  head: ({ match }) => {
    const { locale, t } = headT(match);
    return pageHead({
      title: t.cloudSave.title,
      description: t.cloudSave.description,
      path: "/cloud-save",
      locale,
    });
  },
  component: CloudSavePage,
});

/** What /start asks, written out for every case at once, for players searching why Sync stopped. */
function CloudSavePage() {
  const t = useT();
  const s = t.start;
  const c = t.cloudSave;
  return (
    <>
      <SiteHeader />
      <main className="app-shell ppp-page">
        <section className="panel start">
          <h1 className="panel-title">{c.title}</h1>
          <div className="start-question">
            <p className="meta">
              <Rich text={c.lost} />
            </p>
            <p className="meta">{c.kept}</p>
          </div>
          <div className="start-next">
            <span />
            <Link to="/start" className="btn start-go">
              {s.cta} <Arrow />
            </Link>
          </div>
        </section>
        <section className="panel start">
          <Outcome rooted title={c.rooted} note={s.rootFallback}>
            <p className="meta">{s.rootText}</p>
          </Outcome>
        </section>
        <section className="panel start">
          <Outcome rooted={false} title={s.rebuildTitle} note={s.declared}>
            {(["android", "ios", "gone"] as const).map((device) => (
              <p key={device} className="meta">
                <strong>{s[device]}.</strong>{" "}
                <Rich
                  text={s[`${device}Text`]}
                  href={device === "ios" ? "/phigrospp?device=ios" : undefined}
                />
              </p>
            ))}
          </Outcome>
        </section>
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
      </main>
    </>
  );
}
