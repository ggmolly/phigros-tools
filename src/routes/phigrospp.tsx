import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useRef } from "react";
import { Page } from "../components/chrome";
import {
  Device,
  Install,
  OtherDevice,
  Save,
  type Step,
  Sync,
  Timeline,
} from "../components/onboarding";
import { type Answers, DEVICES, SAVES } from "../components/question";
import type { Media } from "../mods";
import { getRelease } from "../releases";
import { headT, pageHead } from "../seo";

export const Route = createFileRoute("/phigrospp")({
  // the answers are the address, so each step can be linked
  validateSearch: (search): Answers => ({
    device: DEVICES.find((device) => device === search.device),
    step: search.step === "save" || search.step === "sync" ? search.step : undefined,
    from: SAVES.find((from) => from === search.from),
    root: typeof search.root === "boolean" ? search.root : undefined,
    taptap: search.taptap === false ? false : undefined,
    channel: search.channel === "beta" ? "beta" : undefined,
  }),
  // the release note that shows the game's Profile settings, where the last step happens
  loader: () => getRelease({ data: "sync-and-profile" }),
  head: ({ match }) => {
    const { locale, t } = headT(match);
    return pageHead({
      title: t.tabs.phigrospp,
      description: t.pppPage.description,
      path: "/phigrospp",
      locale,
    });
  },
  component: PhigrosppPage,
});

function PhigrosppPage() {
  const answers = Route.useSearch();
  const { device, from, root, taptap, channel } = answers;
  const step: Step = answers.step ?? (device ? "install" : "device");
  const profile = Route.useLoaderData()?.note.blocks.find(
    (block): block is Media => block.kind === "media" && block.src === "profile.webp",
  );
  // an answer brings what follows it: the next question or step takes the focus the answered tile had
  const flow = useRef<HTMLElement>(null);
  const loaded = useRef(false);
  // biome-ignore lint/correctness/useExhaustiveDependencies: the answers are what moves the focus
  useEffect(() => {
    if (loaded.current) flow.current?.querySelector<HTMLElement>("h2")?.focus();
    loaded.current = true;
  }, [step, device, from, root, taptap]);
  return (
    <Page className="ppp-page">
      <section className="panel start" ref={flow}>
        <Timeline step={step} device={device} channel={channel} />
        <h1 className={step === "device" ? "ppp-title" : "sr-only"}>
          Phigros<span>++</span>
        </h1>
        {step === "device" && <Device />}
        {step === "install" && <Install {...answers} />}
        {step === "save" && <Save {...answers} />}
        {step === "sync" && <Sync media={profile} />}
      </section>
      {answers.step && <OtherDevice />}
    </Page>
  );
}
