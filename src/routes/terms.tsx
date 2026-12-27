import { createFileRoute, Link } from "@tanstack/react-router";
import { Page } from "../components/chrome";
import { DISCORD, englishOnlyMeta, headT, pageLinks, pageMeta } from "../seo";

const PATH = "/terms";
const TITLE = "Terms of service";
const DESCRIPTION =
  "The rules for using phigros.tools, Phigros++ and the phigros.tools Discord bot, what they promise and what they don't.";

const PARTS: { title: string; text: string[] }[] = [
  {
    title: "What these terms cover",
    text: [
      "They cover phigros.tools and docs.phigros.tools, the Phigros++ app with its built-in mods, and the phigros.tools bot on Discord. By using any of them, you agree to these terms.",
      "These are unofficial fan-made tools, free of charge, made by one person and not affiliated with Pigeon Games or TapTap. Phigros and its songs, charts and art belong to their owners. Your use of the game itself stays under the game's own terms.",
    ],
  },
  {
    title: "Playing fair",
    text: [
      "Records and leaderboards only mean something if everyone's plays are real. Don't upload replays you didn't play yourself, forge, edit or replay someone else's plays, use tools that play for you, or try to get around the replay checks.",
      "A record that looks cheated may be hidden or removed and its profile unlisted, without notice. Records of a save you rebuild, typed in or imported, never count in the rankings until your plays reach them.",
    ],
  },
  {
    title: "Using the services",
    text: [
      "Don't attack, overload or scrape the site, the bot or the rooms, don't get around their rate limits, and don't use them to harass, impersonate or spam other players.",
      "What you write (your name, self-introduction, room chat, roadmap posts) must not be hateful or sexual, nor break anyone else's rights. It may be removed, and a profile breaking these terms may be unlisted or deleted.",
      "Your profile's 16 recovery words are the only way back to it: keep them private. Anyone who has them controls the profile, and they can't be recovered for you.",
    ],
  },
  {
    title: "The Discord bot",
    text: [
      "The bot answers commands from what profiles already show publicly on phigros.tools, and nothing acts on a profile from Discord. Linking your Discord account is approved on this site and undone with /unlink.",
      "Using it also falls under Discord's own terms. Commands are rate limited, and the bot may stop answering an account or server that abuses it.",
    ],
  },
  {
    title: "Phigros++, mods and fan charts",
    text: [
      "Phigros++ changes the game you install it on. Install it at your own risk: a game update may break it until it's updated, and it never touches your save beyond what the privacy policy lists.",
      "Mods from the catalog are made by their authors, and fan charts from PhiZone and Phira by their charters, under their own terms. Phigros++ checks that a mod is signed by its author's key, not what it does.",
    ],
  },
  {
    title: "No guarantees",
    text: [
      "Everything is provided as it is, without any warranty. It may change, break, lose data or stop at any time, and as far as the law allows, no one behind it is liable for any loss from using it.",
    ],
  },
  {
    title: "Changes and contact",
    text: [
      "These terms may change; the date above tells when they last did, and using the services afterwards means accepting the new ones. You can stop using them at any time, and ask for your profile to be deleted.",
    ],
  },
];

export const Route = createFileRoute("/terms")({
  head: ({ match }) => {
    const { locale } = headT(match);
    return {
      meta: [
        ...pageMeta({ title: TITLE, description: DESCRIPTION, path: PATH, locale }),
        ...englishOnlyMeta(locale),
      ],
      links: pageLinks(PATH, locale, true),
    };
  },
  component: TermsPage,
});

function TermsPage() {
  return (
    <Page>
      <section className="panel privacy-page">
        <h1 className="panel-title">{TITLE}</h1>
        <p>
          The rules for using phigros.tools, Phigros++ and the phigros.tools Discord bot. What is
          kept about you is in the <Link to="/privacy-policy">privacy policy</Link>. Last changed on
          13 December 2026.
        </p>
        {PARTS.map(({ title, text }) => (
          <div key={title} className="privacy-part">
            <h2>{title}</h2>
            {text.map((line) => (
              <p key={line}>{line}</p>
            ))}
          </div>
        ))}
        <p>
          For any question about these terms, ask on the{" "}
          <a href={DISCORD} target="_blank" rel="noopener noreferrer">
            Discord server
          </a>
          .
        </p>
      </section>
    </Page>
  );
}
