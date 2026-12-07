// the roadmap: a thread of the Discord server's suggestions or bug-reports forum is an idea here, kept the same
// on both by the site's bot (bot/roadmap.ts, server/roadmap.ts)
// nothing is imported here, the bot takes this file whole
export const KINDS = ["suggestions", "bugs"] as const;
export type Kind = (typeof KINDS)[number];

// a stage is the thread's tag of the same name on Discord. in the order they're gone through, the last one won
export const STAGES = {
  suggestions: ["new", "wip", "beta", "stable", "abandoned"],
  bugs: ["new", "wip", "fixed"],
} as const;
export type Stage = (typeof STAGES)[Kind][number];

// where an idea still waits for something, what a forum's count is of
export const OPEN: readonly Stage[] = ["new", "wip", "beta"];
export type Open = Record<Kind, number>;

export const TITLE = 100; // a thread's name on Discord
export const BODY = 1800; // a message's 2000, less who posted it from the site

// `name` is a Discord user's username when they posted. from the site, `player` is the profile's id and `name`
// its name#number then
export interface Author {
  name: string;
  player?: string;
}

// only suggestions are upvoted
export interface IdeaRow {
  id: string;
  kind: Kind;
  title: string;
  stage: Stage;
  votes: number;
}

// a message under a thread, by its id on Discord. `edited` is when it last was, if ever
export interface Reply {
  id: string;
  by: Author;
  body: string;
  at: number;
  edited: number | null;
}

// `path` is each stage it went through with when, the last being where it stands
export interface Idea extends IdeaRow {
  body: string;
  path: [Stage, number][];
}

// what only admins are given of an idea: who posted it, its thread and what was answered there
export interface Behind {
  by: Author;
  url: string;
  replies: Reply[];
}

const INK: Record<Exclude<Stage, "new">, [fill: string, ink: string]> = {
  wip: ["#f5f25b", "#2b2a00"],
  beta: ["#8fdcff", "#06202b"],
  stable: ["#5fc45f", "#06240a"],
  fixed: ["#5fc45f", "#06240a"],
  abandoned: ["#4a4a52", "#ffffff"],
};
// a stage's colour and the ink on it for the link card and the bot's embed, as styles/roadmap.css paints them
export const stageInk = (kind: Kind, stage: Stage): [fill: string, ink: string] =>
  stage !== "new" ? INK[stage] : kind === "bugs" ? ["#c43a33", "#ffffff"] : ["#e6e6ea", "#000000"];
