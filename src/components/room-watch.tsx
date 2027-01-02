import {
  Button,
  Dialog,
  DialogActions,
  DialogClose,
  DialogHead,
  DialogText,
  DialogTitle,
  Field,
  FieldError,
  FieldLabel,
  Input,
} from "judgeline";
import { useEffect, useRef, useState } from "react";
import { catalogSong } from "../catalog";
import {
  createJudge,
  modChart,
  type RawChart,
  type ReplayFrame,
  replayHeader,
  strainsOf,
} from "../coo";
import { chartDataFile, fetchBytes, gameFile } from "../game";
import { useT } from "../i18n";
import { wsUrl } from "../live";
import { LEVELS, type LevelName } from "../modules";
import { type Chart, parseChart } from "../player/chart";
import type { Play } from "../player/render";
import type { PlayerName } from "../plays";
import { drawFingers, toPlay } from "../replay-play";
import type { RoomChart, RoomView } from "../rooms";
import { ChartPlayer } from "./chart-player";
import { PlayerTag } from "./plays";
import { Section } from "./primitives";
import { Status } from "./rooms";

const RECONNECT = 2000; // ms

// `data` is a base64 replay of the frames since the last ones, the return value stops listening
export type Frames = (listener: (player: string, data: string) => void) => () => void;

// an anonymous socket to server/rooms.ts that gets the room without chat and the followed player's frames
// `room` is undefined until watching, null once closed
export function useRoomWatch(id: string) {
  const [room, setRoom] = useState<RoomView | null>();
  const [error, setError] = useState<string>();
  const socket = useRef<WebSocket>(undefined);
  const listeners = useRef(new Set<(player: string, data: string) => void>());
  // what a reconnect resumes: the password, who is followed and how many of their parts arrived
  const kept = useRef({ password: "", player: "", parts: 0, over: true });
  const [connect] = useState(() => () => {
    const ws = new WebSocket(wsUrl("/api/room"));
    const { player, parts } = kept.current;
    ws.onopen = () => {
      ws.send(JSON.stringify({ t: "watch", room: id, password: kept.current.password }));
      if (player) ws.send(JSON.stringify({ t: "follow", player, from: parts }));
    };
    ws.onmessage = (event) => {
      const m = JSON.parse(event.data);
      if (m.t === "room") setRoom(m.room);
      else if (m.t === "frames" && m.player === kept.current.player) {
        kept.current.parts++;
        for (const listener of listeners.current) listener(m.player, m.data);
      } else if (m.t === "error") {
        kept.current.over = true;
        setError(m.code);
        ws.close();
      }
    };
    ws.onclose = () => {
      if (socket.current === ws && !kept.current.over) setTimeout(connect, RECONNECT);
    };
    socket.current = ws;
  });
  useEffect(
    () => () => {
      kept.current.over = true;
      socket.current?.close();
    },
    [],
  );
  const watch = (password: string) => {
    kept.current = { password, player: "", parts: 0, over: false };
    socket.current?.close();
    setError(undefined);
    connect();
  };
  const [follow] = useState(() => (player: string) => {
    Object.assign(kept.current, { player, parts: 0 });
    socket.current?.send(JSON.stringify({ t: "follow", player, from: 0 }));
  });
  const [frames] = useState(() => {
    const frames: Frames = (listener) => {
      listeners.current.add(listener);
      return () => listeners.current.delete(listener);
    };
    return frames;
  });
  return { room, error, watch, follow, frames };
}

export function WatchDialog({
  open,
  error,
  onWatch,
  onClose,
}: {
  open: boolean;
  error?: string;
  onWatch: (password: string) => void;
  onClose: () => void;
}) {
  const t = useT();
  const wrong =
    error === "password" ? t.rooms.wrongPassword : error === "full" ? t.rooms.tooMany : undefined;
  return (
    <Dialog modal={open} closedby="any" onClose={onClose}>
      <DialogHead>
        <DialogTitle>{t.rooms.watchTitle}</DialogTitle>
        <DialogClose aria-label={t.ppp.close} />
      </DialogHead>
      <DialogText>{t.rooms.watchText}</DialogText>
      <form
        className="grid gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          onWatch(String(new FormData(e.currentTarget).get("password") ?? ""));
        }}
      >
        <Field>
          <FieldLabel>{t.rooms.password}</FieldLabel>
          <Input name="password" type="password" required maxLength={64} autoComplete="off" />
          {wrong && <FieldError>{wrong}</FieldError>}
        </Field>
        <DialogActions>
          <Button type="submit">{t.rooms.watch}</Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}

interface Stream {
  parsed: Chart;
  strains: Float64Array;
  frames: ReplayFrame[];
  overlay: ReturnType<typeof drawFingers>;
  live: () => number;
}

// frames are judged on arrival with the modifiers and Random seed they carry, then drawn a moment behind
export function RoomWatch({
  chart,
  player,
  frames,
}: {
  chart: RoomChart;
  player: PlayerName;
  frames: Frames;
}) {
  const t = useT();
  const song = catalogSong(chart.song);
  const [stream, setStream] = useState<Stream>();
  const [play, setPlay] = useState<Play & { hits: Chart["hits"] }>();
  const [error, setError] = useState<string>();

  // frames that arrive before the chart loads wait for it
  useEffect(() => {
    let phc: Uint8Array | undefined;
    let judging: { raw: RawChart; judge: ReturnType<typeof createJudge> } | undefined;
    let current: Stream | undefined;
    let stopped = false;
    const waiting: string[] = [];
    const take = (data: string) => {
      const chunk = Uint8Array.from(atob(data), (c) => c.charCodeAt(0));
      const header = replayHeader(chunk);
      if (!judging || !current) {
        const played = modChart(phc!, header.mods, header.seed, header.mirror === 1);
        const all: ReplayFrame[] = [];
        judging = { raw: played, judge: createJudge(phc!, header) };
        current = {
          parsed: parseChart(played),
          strains: strainsOf(phc!),
          frames: all,
          overlay: drawFingers(header, all),
          live: () => all.at(-1)?.t ?? 0,
        };
        setStream(current);
      }
      current.frames.push(...judging.judge.feed(chunk));
      setPlay(toPlay(judging.raw, current.parsed, judging.judge.result, header));
    };
    const stop = frames((id, data) => {
      if (id !== player.id) return;
      if (phc) take(data);
      else waiting.push(data);
    });
    fetchBytes(chartDataFile(chart.song, chart.level))
      .then((data) => {
        if (stopped) return;
        phc = data;
        for (const each of waiting.splice(0)) take(each);
      })
      .catch((reason: Error) => setError(t.player.loadError(reason.message)));
    return () => {
      stopped = true;
      stop();
      judging?.judge.free();
    };
  }, [chart.song, chart.level, player.id, frames, t]);

  if (!song) return null;
  const level = chart.level as LevelName;
  const constant = song.constants[LEVELS.indexOf(level)] ?? 0;
  return (
    <Section title={<PlayerTag player={player} />} end={<Status live>{t.rooms.live}</Status>}>
      {error ? (
        <p className="text-dim">{error}</p>
      ) : stream ? (
        <ChartPlayer
          chart={stream.parsed}
          strains={stream.strains}
          background={gameFile(`/covers/${song.id}.avif`)}
          music={gameFile(`/music/${song.id}.webm`)}
          title={song.title}
          level={`${level}  Lv.${Math.floor(constant)}`}
          overlay={stream.overlay}
          play={play}
          live={stream.live}
          chartKey={`${song.id}.${level}`}
        />
      ) : (
        <p className="text-dim">{t.rooms.waitingPlay}</p>
      )}
    </Section>
  );
}
