import { createFileRoute } from "@tanstack/react-router";
import {
  DocumentCode,
  DocumentLink,
  DocumentList,
  DocumentText,
  LongTable,
  TableCell,
  TableRow,
} from "judgeline";
import { Legal, Part } from "../components/legal";
import { Scroll, TableHead } from "../components/primitives";
import { DISCORD, englishOnlyMeta, headT, pageLinks, pageMeta } from "../seo";

const PATH = "/privacy-policy";
const TITLE = "Privacy policy";
const DESCRIPTION =
  "What phigros.tools and Phigros++ never collect, what they keep under a pseudonymous key, with an example of each value and why it's kept.";

// what is kept, an example of it and why
type Row = [string, string, string];
interface Kept {
  title: string;
  text: string[];
  rows?: Row[];
}

const PARTS: Kept[] = [
  {
    title: "Your profile is a key, not an identity",
    text: [
      "There is no account to sign up for. When you turn Sync on, Phigros++ makes a key pair on your device: its secret half never leaves the device and is shown to you as 16 recovery words, the server only ever gets the public half. A browser or another phone you sign in makes a key of its own, added to the profile.",
      "Everything listed below is tied to that public key, its public id (such as 3f9a1c07be52) and the name you play under in Phigros (such as Rhythm#0042). Nothing connects them to who you are unless you write it in your name or self-introduction yourself.",
    ],
  },
  {
    title: "Visiting the site",
    text: [
      "Each page you open is counted, unless your browser sends Do Not Track or Global Privacy Control, in which case nothing is kept at all. Rows are deleted after 90 days, leaving only daily totals of views and visitors.",
    ],
    rows: [
      ["The page you opened", "/charts/Rrharil.TeamGrimoire", "Knowing which pages are used"],
      ["The site of the page that linked you", "google.com", "Knowing how people find the site"],
      ["Your browser and kind of device", "Firefox, mobile", "Knowing what the site must work on"],
      ["Your country, as Cloudflare gives it", "FR", "Knowing which languages to translate into"],
      [
        "A visitor hash, made from your address and browser with a secret that changes every day",
        "9c1e04a7d2b35f80",
        "Counting visitors without knowing who they are: it can't be turned back into your address, nor followed from one day to the next",
      ],
    ],
  },
  {
    title: "Cookies and browser storage",
    text: ["The site sets no tracking cookie and loads no script, font or file from another site."],
    rows: [
      ["The lang cookie", "fr", "Showing the language you picked"],
      ["The tz cookie", "Europe/Paris", "Showing dates and times in your time zone"],
      [
        "The ppp cookie, only once you sign in, for a year",
        "3f9a1c07be52.<device key>.<signature>",
        "Opening your pages with your save already shown",
      ],
      ["Your browser's key, in IndexedDB", "<ed25519 key pair>", "Signing in to your profile"],
      ["The player's volume, in localStorage", "0.6", "Keeping the volume you chose"],
      [
        "A save you're rebuilding, in localStorage",
        "<the scores typed or brought in so far>",
        "Not losing them before you're done",
      ],
      [
        "The editor's window id, in sessionStorage",
        "a41f09c2e7b3d815",
        "Keeping the editor paired when the page reloads",
      ],
    ],
  },
  {
    title: "Error reports",
    text: [
      "When a page of the site or Phigros++'s own code breaks (never a mod you installed), it reports the error so it can be fixed. Phigros++ sends them whether Sync is on or not, at most 5 per launch, without your profile's key. Each is written to the logs, kept 365 days, and posted once to a Discord channel only the site's admins read.",
    ],
    rows: [
      [
        "The error and its stack trace",
        "attempt to index a nil value (field 'judge')",
        "Finding the bug",
      ],
      ["Where it happened", "/leaderboard, or the game's song list", "Finding the bug"],
      [
        "The versions running",
        "Phigros++ 1.3.1, android:4.1.0.1, Android 16",
        "Knowing which build broke",
      ],
      ["The game's language and screen size", "en, 2560x1600", "Finding text and layout bugs"],
      [
        "The mods installed from GitHub",
        "someone/better-hud@1.2.0",
        "Knowing whether a mod is involved",
      ],
      [
        "The song played, its difficulty and modifiers, if any",
        "Rrharil.TeamGrimoire [IN]",
        'Playing it again to see the error. A song of a private chapter, such as the editor\'s, is only told as "private"',
      ],
      ["Your browser and kind of device, on the site", "Chrome, mobile", "Finding browser bugs"],
      ["Your country", "FR", "Telling a network issue in one region apart"],
      [
        "Your public id, if signed in on the site",
        "3f9a1c07be52",
        "Checking whether the error comes from a save",
      ],
    ],
  },
  {
    title: "Server logs",
    text: [
      "The server writes a line for each request and for what happens in rooms and between friends, kept 365 days. A line names a signed-in player by their public id at most, never an address, a request's body, a key, a password, a room's name or a chat line.",
    ],
    rows: [
      [
        "A request",
        "PUT /api/records, 200, 41 ms, 3f9a1c07be52",
        "Finding failing or slow requests",
      ],
      [
        "An event between players",
        "friends.invite, 3f9a1c07be52 to 81c27d0e4f19",
        "Understanding what went wrong when a player reports a problem",
      ],
    ],
  },
  {
    title: "Sync to phigros.tools",
    text: [
      "Nothing in this part leaves your device until you turn on Sync to phigros.tools in Phigros++'s settings. Upload my save, Upload replays and Upload play stats can each be turned off, and Upload over mobile data off waits for Wi-Fi. It's all kept while your profile exists.",
    ],
    rows: [
      [
        "Your profile: the game's name, self-introduction, avatar, background and whether it's unlisted",
        'Rhythm, "φ or nothing", Shadow, unlisted: no',
        "Showing your profile",
      ],
      [
        "Your record on each chart",
        "Rrharil.TeamGrimoire, IN, 998,412, 99.42%, Full Combo",
        "Your RKS and the rankings",
      ],
      [
        "Your save, as the game encrypts it for its cloud",
        "<progress, records, settings, Data>",
        "Showing it on the site, and loading it on another device when you ask",
      ],
      [
        "A summary of each song you finish",
        "score 991,004, accuracy 98.7%, max combo 1,322, 1,301 / 18 / 2 / 1, 2m 14s, modifiers",
        "Your stats, recent plays and activity",
      ],
      [
        "Your replays of new bests, ties and challenges",
        "<see Replays below>",
        "Checking each score was really played, so leaderboards are fair",
      ],
      [
        "Each device signed in, named after its model or browser until you rename it",
        "Pixel Tablet, Firefox on Linux, added 2026-11-02",
        "Listing them in Devices so you can remove one",
      ],
      [
        "An id of your device, kept only as a keyed hash",
        "3f9a0c41d2e87b65…",
        "Keeping a device banned for cheating from syncing another profile",
      ],
      [
        "When you were last seen",
        "2026-12-06 14:02",
        "Counting players active each day, only the last time is kept",
      ],
      ["Your RKS and rank, once a day", "15.82, #214", "Drawing your RKS over time"],
    ],
  },
  {
    title: "Replays",
    text: [
      "A replay is every touch of a play with what it was played on, so the server can play it again and check its score. Anyone can download an uploaded replay with what plays and judges it. Your device model, system, refresh and frame rates, the clocks of each frame, the list of your mods and files and your device's signature are left out of it and only shown to the site's admins. The replays streamed live to a room or a friend leave out the device, system, frame rate and files.",
    ],
    rows: [
      [
        "Each touch: finger, position and time",
        "finger 1, (0.41, 0.77), 83.204 s",
        "Playing it again to check the score",
      ],
      [
        "The chart, score, judgments and timing",
        "Rrharil.TeamGrimoire [IN], 8 early, 3 late",
        "Checking it against what the touches give",
      ],
      [
        "Your device model and system",
        "Pixel Tablet, Android 16",
        "Telling a device's timing issue from cheating",
      ],
      [
        "Your screen, frame rate and offset",
        "2560x1600, 276 dpi, 120 Hz, 120 fps, offset 40 ms",
        "Judging touches as your game did",
      ],
      [
        "The game and Phigros++ versions",
        "4.1.0.1, 1.3.1",
        "Judging with the rules of that version",
      ],
      [
        "The files of Phigros++ and your mods, with the start of their hash",
        "mods/hud.lua:9f2c01ab",
        "Knowing whether a mod could change how the play was judged",
      ],
      [
        "The mods changing how your game looks or sounds (note skins, hit effects, line colors, hitsounds) and their versions",
        "someone/neon-notes@v1.2.0: note, effect",
        "Showing the site's admins which skin a play was made with",
      ],
    ],
  },
  {
    title: "Friends, rooms and favorites",
    text: [
      "Once you have a profile, Phigros++ tells the server whether you're online and which song you're playing, so your friends see it. If you chose to appear invisible, the server keeps it from everyone. While a friend watches you, your touches go through the server to them and are never kept.",
      "In a room, the matches of a room without a password are kept with each player's result and shown on the site. Chat lines and passwords are passed on to the room's players only and never kept.",
    ],
    rows: [
      [
        "Who you asked to be friends with, and when",
        "3f9a1c07be52 to 81c27d0e4f19, 2026-11-20",
        "Your friends list in the game and on the site",
      ],
      [
        "Challenges sent to a friend, until they expire",
        "beat 998,412 on Rrharil.TeamGrimoire [IN]",
        "Telling your friend, then you, the result",
      ],
      [
        "The matches of rooms without a password",
        'Room "chill", Rrharil.TeamGrimoire [IN], 1st, 991,004',
        "The room's past matches on the site",
      ],
      [
        "The tournaments you host, help with or play in, their brackets and results",
        'Tournament "Spring cup", 3rd seed, lost its final',
        "The tournament's page in the game and on the site",
      ],
      [
        "The IN and AT charts you had unlocked when you joined a tournament, until it ends",
        "Rrharil.TeamGrimoire [IN]",
        "Telling whether you have enough songs for each round",
      ],
      [
        "The songs you star",
        "Rrharil.TeamGrimoire",
        "Your favorites on every device, your profile page and the Discord bot's /favorites",
      ],
    ],
  },
  {
    title: "The roadmap",
    text: [
      "The roadmap shows the threads of the suggestions and bug-reports forums of the site's Discord server. A thread you open there and the replies you write under one are copied here as they are: what you edit on Discord is edited here, and what is deleted there is erased from the site at once. The roadmap shows a thread's title and text to everyone. Who wrote it, the link to the thread and the replies under it are only shown to the site's admins. Reactions and attached files are never read.",
      "A suggestion or a bug you post from the site is opened as a thread on Discord by the site's bot, signed with your name and a link to your profile. It stays there until a moderator of the server or an admin of the site removes it.",
    ],
    rows: [
      [
        "The title and text of a thread, and the text of each reply under it",
        "Practice mode that loops a section",
        "Showing them on the roadmap",
      ],
      [
        "The Discord username and id of who wrote each",
        "kairos_7, 903344102938477620",
        "Saying who wrote it. The id is kept to tell apart two users of the same name and is never shown",
      ],
      [
        "For a post made here, your profile and its name then",
        "3f9a1c07be52, Rhythm#0042",
        "Signing the thread and linking your page",
      ],
      [
        "The suggestions you upvote, and when",
        "3f9a1c07be52 on a suggestion, 2026-12-09",
        "Counting one upvote per profile",
      ],
    ],
  },
  {
    title: "Moderation of the Discord server",
    text: [
      "When an admin of the site's Discord server warns, times out or bans someone there with its bot, the site keeps it. Timeouts and bans show on the Punishments page with the username, the reason and the dates, never with a link to a profile. Warnings, and the message a punishment is about, are only shown to the admins on Discord.",
      "The bot has the messages sent on that server read by an AI model running on the site's own server, to find ads, scams, threats and the like. They go to no other company and train nothing. What the model finds is shown to the admins on Discord, who alone decide, and the other messages aren't kept.",
    ],
    rows: [
      [
        "Your Discord id and username, the punishment with its reason and dates, and the admin's username",
        "903344102938477620, kairos_7, a timeout of 1 day for No spam or ads, by ggmolly",
        "Showing timeouts and bans to everyone, and telling admins how many times someone was punished before",
      ],
      [
        "The messages you send on the site's Discord server, only while they're read",
        "join my server, discord.gg/example",
        "Telling the admins about ads, scams, threats and the like",
      ],
    ],
  },
  {
    title: "The Discord bot",
    text: [
      "The phigros.tools bot answers commands on Discord from what your profile already shows. Linking it to your profile is your choice, approved on this site, and /unlink or this site's Link page undoes it.",
    ],
    rows: [
      [
        "Your Discord id and username, once you link your profile",
        "903344102938477620, kairos_7",
        "Knowing whose profile your commands are about",
      ],
      ["What you chose with /settings", "theme star, badge top", "Drawing your cards your way"],
      [
        "The servers you used the bot in, once linked",
        "862922438182567976",
        "That server's leaderboard",
      ],
      [
        "Each command you use, for 90 days: its name, where you used it, whether it worked and how long it took, with a hash of your Discord id and server that changes every day",
        "b30, a server, drew a card in 1.2 s, 9c1e04a7d2b35f80",
        "Knowing which commands are used and fixing the ones that fail, without following anyone from one day to the next",
      ],
    ],
  },
];

const NEVER = [
  "Your email address, phone number, real name or any password.",
  "Your TapTap account or its session token: when you bring your save over from TapTap on the Rebuild page, your browser asks TapTap for it itself. TapTap refuses one of those requests from a browser, the one for your TapTap name and id, so the server passes it on, without keeping or logging what it says.",
  "Your IP address: the server only holds it in memory to limit abuse (new profiles, pages open at once) and to tell whether the editor's window is on the same network as your game.",
  "Your location, contacts, photos, camera, microphone, advertising ids, Android ID, serial number or the apps you have.",
  "Your browser's user agent, unless it's a bot.",
  "Room chat lines and passwords.",
  "Your editor projects and their songs, which only go to the browser you paired, through a relay that keeps nothing.",
  "The game you patch for iOS on the Phigros++ page: your browser patches it without uploading it.",
  "Anything through analytics, ad or tracking scripts: there are none, on the site or in Phigros++.",
];

const PUBLIC = [
  "Your name, self-introduction, avatar, background, RKS, records, recent plays and activity show on your profile page, and your best plays on each chart's leaderboard. An unlisted profile is left out of the rankings.",
  "Your favorites show on your profile page and with the Discord bot's /favorites, unless you hide them.",
  "Uploaded replays can be downloaded by anyone, without your device model, system or mods (see Replays).",
  "A new top 10 place on a chart is posted with your name on the site's Discord server, unless your profile is unlisted.",
  "A ban shows on your profile page and on the Punishments page, with its reason and dates.",
  "A timeout or a ban on the site's Discord server shows on the Punishments page with your Discord username, its reason and dates.",
  "A thread you open in the Discord server's suggestions or bug-reports forum, and a reply you write under one, are copied to the roadmap: a thread's title and text are public, your Discord username and your replies are only shown to the site's admins. What you post on the roadmap from the site shows on Discord with your name, and on the site without it. Your upvotes only show as a count.",
];

const OTHERS = [
  "Cloudflare: every request to phigros.tools goes through it, as for most websites, so it sees your address and what you ask for.",
  "GitHub: Phigros++ checks for an update each time the game starts, and downloads updates and the mods you install from there. Only a plain download request is sent.",
  "PhiZone and Phira: browsing Fan charts asks their sites directly, with what you type in the search.",
  "TapTap: only if you log in with it, on the Rebuild page or in the game, which asks its servers in China directly.",
];

const DEVICE = [
  "Phigros++ keeps its settings, a recording of each play (unless you turn off Record replays), the charts and mods you download, your editor projects and the uploads waiting for a connection in its phigros++ folder.",
  "Your profile's secret key stays in the app's private folder, which only Phigros++ can read.",
  "With Sync on, Phigros++ sets the game's name and self-introduction to your profile's and takes back the records phigros.tools has better than your save. It loads your profile's save over the game's only once you agree.",
];

const CONTROL = [
  "Turn off Sync, or any of its uploads, in Phigros++'s settings at any time.",
  "Remove a device from Devices, or sign out of the site, which forgets its key and cookie.",
  "Make your profile unlisted to leave the rankings.",
  'Hide your favorites with "Show on my profile" under Favorites, on your Overview.',
  "Unlink Discord with /unlink, or from the Link page of the site.",
];

export const Route = createFileRoute("/privacy-policy")({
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
  component: PrivacyPage,
});

const List = ({ items }: { items: string[] }) => (
  <DocumentList className="grid max-w-208 gap-1.5 ps-5">
    {items.map((item) => (
      <li key={item}>{item}</li>
    ))}
  </DocumentList>
);

const CELL = "py-2 align-top";

function PrivacyPage() {
  return (
    <Legal title={TITLE}>
      <DocumentText className="max-w-208">
        This is everything phigros.tools and Phigros++ keep about you, with an example of each value
        and why it's kept. Most of it serves diagnostics, finding out what breaks and fixing it, and
        all of it is tied to a pseudonymous key rather than to you. Last changed on 27 December
        2026.
      </DocumentText>

      <Part title="What we never collect">
        <List items={NEVER} />
      </Part>

      {PARTS.map(({ title, text, rows }) => (
        <Part key={title} title={title} text={text}>
          {rows && (
            <Scroll aria-label={title} className="mt-4">
              <LongTable className="min-w-xl">
                <TableHead names={["What", "Example", "Why"]} />
                <tbody>
                  {rows.map(([what, example, why]) => (
                    <TableRow key={what}>
                      <TableCell className={CELL}>{what}</TableCell>
                      <TableCell className={CELL}>
                        <DocumentCode className="wrap-anywhere">{example}</DocumentCode>
                      </TableCell>
                      <TableCell className={CELL}>{why}</TableCell>
                    </TableRow>
                  ))}
                </tbody>
              </LongTable>
            </Scroll>
          )}
        </Part>
      ))}

      <Part title="What others can see">
        <List items={PUBLIC} />
      </Part>

      <Part title="Other services">
        <List items={OTHERS} />
      </Part>

      <Part title="On your device">
        <List items={DEVICE} />
      </Part>

      <Part title="What you can do">
        <List items={CONTROL} />
      </Part>
      <DocumentText className="mt-3 max-w-208">
        To delete your profile and everything kept with it, or for any question about this page, ask
        on the{" "}
        <DocumentLink href={DISCORD} target="_blank" rel="noopener noreferrer">
          Discord server
        </DocumentLink>
        : deleting is done by hand.
      </DocumentText>
    </Legal>
  );
}
