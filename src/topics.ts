export const topics = {
  player: (id: string) => `player:${id}`,
  chart: (song: string, level: string) => `chart:${song}:${level}`,
  ranking: "ranking",
  roadmap: "roadmap",
  // someone was punished on the Discord server, or it ended early there
  punishments: "punishments",
  // the training script of chartreux told what a run measured
  chartreux: "chartreux",
  rooms: "rooms",
  // the mod catalog changed: its listing or a README
  mods: "mods",
  // a release of Phigros++ was kept, the notes waiting for it show
  releases: "releases",
  room: (id: string) => `room:${id}`,
  tournament: (id: string) => `tournament:${id}`,
  fan: (board: string) => `fan:${board}`,
  // a player's friends list on the site changed
  friends: (id: string) => `friends:${id}`,
  // a player starred or unstarred songs, or voted on the roadmap
  favourites: (id: string) => `favourites:${id}`,
  votes: (id: string) => `votes:${id}`,
  // what /admin shows changed: the counts of server/admin.ts' state, or a minute of gauges was logged
  adminState: "admin:state",
  adminGauges: "admin:gauges",
  // lines were stored in the logs, the Logs tab follows them
  adminLogs: "admin:logs",
};

// "save" carries the upload time in ms, "room" the room as a RoomView JSON, "change" is for anything else
export type LiveEvent = "save" | "room" | "change";
