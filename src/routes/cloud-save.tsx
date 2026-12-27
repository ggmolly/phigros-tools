import { createFileRoute, Link } from "@tanstack/react-router";
import { Arrow } from "../components/arrow";
import { Page } from "../components/chrome";
import { OtherDevice } from "../components/onboarding";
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

// the save step of /phigrospp written out for every case, for players searching why Sync stopped
function CloudSavePage() {
  const t = useT();
  const s = t.start;
  const c = t.cloudSave;
  const install = (
    <Link to="/phigrospp" className="btn start-go">
      {s.install} <Arrow />
    </Link>
  );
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
          <Link to="/phigrospp" search={{ step: "save" }} className="btn start-go">
            {s.cta} <Arrow />
          </Link>
        </div>
      </section>
      <section className="panel start">
        <Outcome
          title={s.taptapTitle}
          steps={[s.taptap1, s.taptap2, s.root3, s.root4]}
          note={s.fallback}
          next={install}
        >
          <p className="meta">{s.taptapText}</p>
        </Outcome>
      </section>
      <section className="panel start">
        <Outcome
          title={c.rooted}
          steps={[s.root1, s.root2, s.root3, s.root4]}
          note={s.fallback}
          next={install}
        >
          <p className="meta">{s.rootText}</p>
        </Outcome>
      </section>
      <section className="panel start">
        <Outcome
          title={s.rebuildTitle}
          steps={[s.rebuild1, s.rebuild2, s.rebuild3]}
          note={s.declared}
          next={
            <Link to="/rebuild" className="btn start-go">
              {s.rebuild} <Arrow />
            </Link>
          }
        >
          {(["android", "gone"] as const).map((device) => (
            <p key={device} className="meta">
              <strong>{s[device]}.</strong> {s[`${device}Text`]}
            </p>
          ))}
        </Outcome>
      </section>
      <OtherDevice />
    </Page>
  );
}
