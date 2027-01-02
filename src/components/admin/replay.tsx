import { Alert, HeaderTitle } from "judgeline";
import { ToText } from "../links";
import { percent } from "../plots";
import { Note, Section } from "../primitives";
import { Judged, why } from "./game";
import {
  Act,
  Acts,
  chartName,
  Failed,
  Player,
  searching,
  Table,
  Tile,
  Tiles,
  tag,
  useAdmin,
  Written,
  when,
} from "./shared";

// a clock that stood still gives no number
const rate = (value: number | null) => (value === null ? "none" : `${value.toFixed(3)}×`);

const FOUND = "grid grid-cols-1 gap-3";

function Listed({ title, list }: { title: string; list: string }) {
  return (
    list && (
      <div>
        <Note>{title}</Note>
        <Written>{list.replaceAll(",", "\n")}</Written>
      </div>
    )
  );
}

// `bare` leaves out what the replay's own page says over its player
export function FoundReplay({ typed, bare }: { typed: string; bare?: boolean }) {
  const { data, error, again } = useAdmin("replay", `q=${encodeURIComponent(typed)}`);
  if (error) return <Failed error={error} />;
  if (data === undefined) return null;
  if (!data) return <Note>No replay has this sha256.</Note>;
  const { header, clocks, signer } = data;
  return (
    <div className={bare ? FOUND : `mt-3.5 border-fill border-t pt-3.5 ${FOUND}`}>
      {!bare && (
        <HeaderTitle level={3} className="flex flex-wrap items-center gap-x-3 text-xl">
          {chartName(data.song, data.level)} <Judged status={data.status} />
        </HeaderTitle>
      )}
      {data.status !== "verified" && data.result && <Alert>{why(data)}</Alert>}
      <Acts>
        {!bare && (
          <ToText to="/replays/$id" params={{ id: data.sha256 }}>
            Watch
          </ToText>
        )}
        <Player id={data.player}>{tag(data)}</Player>
        <ToText to="/admin" search={searching(`sha256:=${data.sha256}`)}>
          Logs
        </ToText>
        <span>sent {when(data.created)}</span>
      </Acts>
      <Tiles>
        {!bare && (
          <>
            <Tile label="Score" value={data.score} />
            <Tile label="Modifiers" value={data.mods} />
            <Tile label="Timing" value={data.timing?.toFixed(2) ?? "none"} />
          </>
        )}
        <Tile label="Game version" value={String(data.game)} />
        <Tile label="Frames a second" value={clocks.fps?.toFixed(1) ?? "none"} />
        <Tile label="Song’s speed" value={rate(clocks.speed)} />
        <Tile label="Song fell behind" value={`${clocks.late?.toFixed(2) ?? "?"} s`} />
        <Tile label="Audio’s clock over system’s" value={rate(clocks.audio)} />
        <Tile label="Frames over system’s clock" value={rate(clocks.delta)} />
        <Tile label="Clocks as if rebuilt" value={percent(clocks.rebuilt, 1, 1)} />
        <Tile label="Delta times off" value={percent(clocks.hooked, 1, 1)} />
        <Tile label="Frames at another time scale" value={clocks.scaled} />
        <Tile label="Frames out of focus" value={clocks.unfocused} />
      </Tiles>
      <Table
        label="Played with"
        columns={[
          { name: "Played with", of: ([what]) => what },
          {
            name: "",
            of: ([, value]) => value,
            show: ([, value]) => <span className="whitespace-normal wrap-anywhere">{value}</span>,
          },
        ]}
        rows={[
          ["Device", header.device],
          ["System", header.os],
          ["Screen", `${header.width}×${header.height}, ${Math.round(header.dpi)} dpi`],
          ["Refresh rate", `${header.refresh.toFixed(1)} Hz, ${header.fps} fps asked`],
          ["Signed by", `${signer.name ?? "a device no longer known"}, ${signer.key.slice(0, 16)}`],
        ]}
      />
      <Listed title="Mods and core files, with the start of their hash" list={header.files} />
      <Listed title="Mods dressing the game" list={header.skin} />
      {data.result && (
        <details>
          <summary>What the judge found</summary>
          <Written>{JSON.stringify(data.result, null, 2)}</Written>
        </details>
      )}
      {data.status === "unverified" && !data.fan && (
        <Act what="judge" text={data.sha256} then={again}>
          Judge it again
        </Act>
      )}
    </div>
  );
}

// under a replay's player
export function ReplayPanel({ id }: { id: string }) {
  return (
    <Section title="Admin" className="mt-4">
      <FoundReplay typed={id} bare />
    </Section>
  );
}
