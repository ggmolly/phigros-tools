import { createFileRoute } from "@tanstack/react-router";
import { Page } from "../components/chrome";
import { OtherDevice } from "../components/onboarding";
import { Section } from "../components/primitives";
import { Go, Outcome } from "../components/question";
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

const TEXT = "max-w-3xl text-dim";

// the save step of /phigrospp written out for every case, for players searching why Sync stopped
function CloudSavePage() {
  const t = useT();
  const s = t.start;
  const c = t.cloudSave;
  const install = <Go to="/phigrospp">{s.install}</Go>;
  return (
    <Page className="flex flex-col gap-4.5">
      <Section level={1} title={c.title}>
        <p className={TEXT}>
          <Rich text={c.lost} />
        </p>
        <p className={`mt-2.5 ${TEXT}`}>{c.kept}</p>
        <div className="mt-4 flex justify-end">
          <Go to="/phigrospp" search={{ step: "save" }}>
            {s.cta}
          </Go>
        </div>
      </Section>
      <Section>
        <Outcome
          title={s.taptapTitle}
          steps={[s.taptap1, s.taptap2, s.root3, s.root4]}
          note={s.fallback}
          next={install}
        >
          <p>{s.taptapText}</p>
        </Outcome>
      </Section>
      <Section>
        <Outcome
          title={c.rooted}
          steps={[s.root1, s.root2, s.root3, s.root4]}
          note={s.fallback}
          next={install}
        >
          <p>{s.rootText}</p>
        </Outcome>
      </Section>
      <Section>
        <Outcome
          title={s.rebuildTitle}
          steps={[s.rebuild1, s.rebuild2, s.rebuild3]}
          note={s.declared}
          next={<Go to="/rebuild">{s.rebuild}</Go>}
        >
          {(["android", "gone"] as const).map((device) => (
            <p key={device}>
              <strong className="font-medium">{s[device]}.</strong> {s[`${device}Text`]}
            </p>
          ))}
        </Outcome>
      </Section>
      <OtherDevice />
    </Page>
  );
}
