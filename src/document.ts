import * as v from "valibot";
import { AppError } from "./i18n/errors";
import {
  type GameKey,
  type GameProgress,
  type ModuleName,
  PARSEABLE_VERSIONS,
  type Profile,
  type Settings,
  type SongRecord,
  type Summary,
} from "./modules";

export interface SaveDocumentV1 {
  schema: "phigros-web-save";
  schemaVersion: 1;
  source: {
    kind: "cloud" | "zip" | "json" | "phigrospp";
    importedAt: string;
    name?: string;
    cloudUpdatedAt?: string;
  };
  moduleVersions: Record<ModuleName, number>;
  /**
   * Set when a save module is newer than this build parses ("newer user 3 2": its version, the newest known) or
   * couldn't be parsed ("failed user"); shown as a banner. Saves imported before kept English sentences.
   */
  warnings?: string[];
  summary?: Summary;
  profile?: Profile;
  settings?: Settings;
  gameKey: GameKey;
  gameProgress: GameProgress;
  songs: SongRecord[];
}

/** The last of the game's song updates a save of 4.0 has applied. The game applies the later ones by itself. */
const SONG_UPDATES = 4;

/**
 * The save a rebuild starts from: what the game's modules hold for a pref it never wrote, except what anyone who
 * played has behind them. The tutorial is done, and the game's own changes to old saves are applied: it would
 * otherwise drop the records 3.9.0 reset, and move records as its song updates did.
 */
export function blankDocument(): SaveDocumentV1 {
  return {
    schema: "phigros-web-save",
    schemaVersion: 1,
    source: { kind: "json", importedAt: new Date().toISOString() },
    moduleVersions: { ...PARSEABLE_VERSIONS },
    profile: { idShown: false, intro: "", avatar: "", background: "" },
    settings: {
      chordSupport: true,
      fcAPIndicator: false,
      enableHitSound: true,
      lowResolutionMode: false,
      device: "",
      brightness: 0.75,
      musicVolume: 1,
      effectVolume: 1,
      hitSoundVolume: 1,
      offset: 0,
      noteScale: 1,
    },
    gameKey: {
      entries: [],
      lanotaReadKeys: 0,
      camelliaReadKey: false,
      sideStory4BeginReadKey: 0,
      oldScoreClearedV390: 1,
    },
    gameProgress: {
      isFirstRun: true,
      legacyChapterFinished: false,
      alreadyShowCollectionTip: false,
      alreadyShowAutoUnlockINTip: false,
      completed: "",
      songUpdateInfo: SONG_UPDATES,
      challengeModeRank: 0,
      money: [0, 0, 0, 0, 0],
      unlockFlagOfSpasmodic: 0,
      unlockFlagOfIgallta: 0,
      unlockFlagOfRrharil: 0,
      flagOfSongRecordKey: 0,
    },
    songs: [],
  };
}

export const MAX_JSON_SIZE = 20_000_000;
const shortString = v.pipe(v.string(), v.maxLength(512));
const isoString = v.pipe(v.string(), v.maxLength(64));
const byte = v.pipe(v.number(), v.integer(), v.minValue(0), v.maxValue(255));
const nonNegativeInt = v.pipe(v.number(), v.integer(), v.minValue(0));
const levelRecord = v.object({
  score: v.pipe(v.number(), v.integer(), v.minValue(0), v.maxValue(1_000_000)),
  accuracy: v.pipe(v.number(), v.minValue(0), v.maxValue(100)),
});
const levels = v.tuple([
  v.nullable(levelRecord),
  v.nullable(levelRecord),
  v.nullable(levelRecord),
  v.nullable(levelRecord),
]);
const song = v.object({
  rawSongId: shortString,
  songId: shortString,
  fc: byte,
  levels,
});
const count = v.object({ cleared: nonNegativeInt, fc: nonNegativeInt, phi: nonNegativeInt });
const counts = v.tuple([count, count, count, count]);
const summary = v.object({
  saveVersion: byte,
  gameVersion: nonNegativeInt,
  challengeModeRank: v.pipe(v.number(), v.integer()),
  rankingScore: v.pipe(v.number(), v.minValue(0), v.maxValue(30)),
  avatar: shortString,
  counts,
});
const profile = v.object({
  idShown: v.boolean(),
  intro: shortString,
  avatar: shortString,
  background: shortString,
});
const settings = v.object({
  chordSupport: v.boolean(),
  fcAPIndicator: v.boolean(),
  enableHitSound: v.boolean(),
  lowResolutionMode: v.boolean(),
  device: shortString,
  brightness: v.number(),
  musicVolume: v.number(),
  effectVolume: v.number(),
  hitSoundVolume: v.number(),
  offset: v.number(),
  noteScale: v.number(),
});
const gameKey = v.object({
  entries: v.pipe(
    v.array(
      v.object({
        key: shortString,
        valueFlags: byte,
        values: v.pipe(v.array(v.nullable(byte)), v.length(5)),
      }),
    ),
    v.maxLength(10_000),
  ),
  lanotaReadKeys: byte,
  camelliaReadKey: v.optional(v.boolean()),
  sideStory4BeginReadKey: v.optional(byte),
  oldScoreClearedV390: v.optional(byte),
});
const gameProgress = v.object({
  isFirstRun: v.boolean(),
  legacyChapterFinished: v.boolean(),
  alreadyShowCollectionTip: v.boolean(),
  alreadyShowAutoUnlockINTip: v.boolean(),
  completed: shortString,
  songUpdateInfo: nonNegativeInt,
  challengeModeRank: v.pipe(v.number(), v.integer()),
  money: v.pipe(v.array(nonNegativeInt), v.length(5)),
  unlockFlagOfSpasmodic: byte,
  unlockFlagOfIgallta: byte,
  unlockFlagOfRrharil: byte,
  flagOfSongRecordKey: byte,
  randomVersionUnlocked: v.optional(byte),
  chapter8UnlockBegin: v.optional(v.boolean()),
  chapter8UnlockSecondPhase: v.optional(v.boolean()),
  chapter8Passed: v.optional(v.boolean()),
  chapter8SongUnlocked: v.optional(byte),
  flagOfSongRecordKeyTakumi: v.optional(byte),
  chapter9UnlockBegin: v.optional(v.boolean()),
  chapter9SecretChallengePendingLifeUnlock: v.optional(v.boolean()),
  chapter9SongUnlocked: v.optional(byte),
  chapter9SecretChallengeLifeTier: v.optional(v.pipe(byte, v.maxValue(15))),
  chapter9SecretChallengeSelectedLifeTier: v.optional(v.pipe(byte, v.maxValue(15))),
  chapter9SecretPassword: v.optional(shortString),
  chapter9Phase2SongUnlocked: v.optional(byte),
  chapter9Phase2Begin: v.optional(v.boolean()),
  chapter9Phase2Passed: v.optional(v.boolean()),
  c9BaselineChallengeReached: v.optional(v.boolean()),
  chapter9Phase2Step: v.optional(byte),
});
const moduleVersions = v.object({
  gameKey: byte,
  gameProgress: byte,
  gameRecord: byte,
  settings: byte,
  user: byte,
});
const saveDocument = v.object({
  schema: v.literal("phigros-web-save"),
  schemaVersion: v.literal(1),
  source: v.object({
    kind: v.picklist(["cloud", "zip", "json", "phigrospp"]),
    importedAt: isoString,
    name: v.optional(shortString),
    cloudUpdatedAt: v.optional(isoString),
  }),
  moduleVersions,
  warnings: v.optional(v.pipe(v.array(shortString), v.maxLength(10))),
  summary: v.optional(summary),
  profile: v.optional(profile),
  settings: v.optional(settings),
  gameKey,
  gameProgress,
  songs: v.pipe(v.array(song), v.maxLength(10_000)),
});
function uniqueSongs(songs: { songId: string }[]) {
  const seen = new Set<string>();
  for (const song of songs) {
    if (seen.has(song.songId)) throw new Error(`duplicate song ID ${JSON.stringify(song.songId)}`);
    seen.add(song.songId);
  }
}

function decodeJson(text: string): unknown {
  if (new Blob([text]).size > MAX_JSON_SIZE)
    throw new AppError("jsonTooLarge", String(MAX_JSON_SIZE / 1_000_000));
  try {
    return JSON.parse(text);
  } catch {
    throw new AppError("invalidJson");
  }
}

function validationError(result: {
  issues?: readonly { message: string; path?: readonly { key: unknown }[] }[];
}): never {
  const issue = result.issues?.[0];
  const path = issue?.path?.map(({ key }) => String(key)).join(".");
  throw new Error(
    `Invalid import${path ? ` at ${path}` : ""}: ${issue?.message ?? "schema mismatch"}`,
  );
}

export function parseJsonDocument(text: string): SaveDocumentV1 {
  const result = v.safeParse(saveDocument, decodeJson(text));
  if (!result.success) validationError(result);
  uniqueSongs(result.output.songs);
  return result.output as SaveDocumentV1;
}
