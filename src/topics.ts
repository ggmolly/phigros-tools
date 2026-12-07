export const topics = {
  player: (id: string) => `player:${id}`,
  chart: (song: string, level: string) => `chart:${song}:${level}`,
  ranking: "ranking",
  roadmap: "roadmap",
  rooms: "rooms",
  room: (id: string) => `room:${id}`,
  fan: (board: string) => `fan:${board}`,
};

// "save" carries the upload time in ms, "room" the room as a RoomView JSON, "change" is for anything else
export type LiveEvent = "save" | "room" | "change";
