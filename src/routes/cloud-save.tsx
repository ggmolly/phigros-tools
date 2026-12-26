import { createFileRoute, Link } from "@tanstack/react-router";
import { Arrow } from "../components/arrow";
import { Page } from "../components/chrome";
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

// the questions of /start written out for every case, for players searching why Sync stopped
function CloudSavePage() {
  const t = useT();
  const s = t.start;
  const c = t.cloudSave;
  return (
    <Page className="ppp-page">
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
        <Outcome by="taptap" title={s.ios} note={s.fallback}>
          <p className="meta">{s.taptapText}</p>
        </Outcome>
      </section>
      <section className="panel start">
        <Outcome by="root" title={c.rooted} note={s.fallback}>
          <p className="meta">{s.rootText}</p>
        </Outcome>
      </section>
      <section className="panel start">
        <Outcome by="rebuild" title={s.rebuildTitle} note={s.declared}>
          {(["android", "gone"] as const).map((device) => (
            <p key={device} className="meta">
              <strong>{s[device]}.</strong> {s[`${device}Text`]}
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
    </Page>
  );
}
