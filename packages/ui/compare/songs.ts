// the songs of game.lua: their name, composer, cover and IN constant
export const SONGS = [
  ["Glaciaxion", "SunsetRay", "Glaciaxion.SunsetRay", 12.6],
  ["Credits", "Frums", "Credits.Frums", 13.7],
  ["Igallta", "Se-U-Ra", "Igallta.SeURa", 15.7],
  ["Distorted Fate", "Sakuzyo", "DistortedFate.Sakuzyo", 15.3],
] as const;

/** 42.3 as "0:42" */
export const clock = (seconds: number) =>
  `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;
