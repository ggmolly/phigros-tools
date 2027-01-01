import type { Color } from "../src";

const cover = (id: string) => `/covers/${id}.avif`;

export const SONGS = [
  { name: "Glaciaxion", composer: "SunsetRay", cover: cover("Glaciaxion.SunsetRay"), level: 12.6 },
  { name: "Credits", composer: "Frums", cover: cover("Credits.Frums"), level: 13.7 },
  { name: "Igallta", composer: "Se-U-Ra", cover: cover("Igallta.SeURa"), level: 15.7 },
  {
    name: "Distorted Fate",
    composer: "Sakuzyo",
    cover: cover("DistortedFate.Sakuzyo"),
    level: 15.3,
  },
];

export const AVATAR = "/avatars/Introduction.avif";

export const COLORS: { color: Color; name: string }[] = [
  { color: "#ffffff", name: "White" },
  { color: "#c43a33", name: "Red" },
  { color: "#ffd14d", name: "Gold" },
  { color: "#99eb8c", name: "Light green" },
  { color: "#a2eeff", name: "Light blue" },
  { color: "#3a78c0", name: "Blue" },
  { color: "#8c66ff", name: "Purple" },
];

/** 42.3 as "0:42" */
export const clock = (seconds: number) =>
  `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;
