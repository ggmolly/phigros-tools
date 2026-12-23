import { Link } from "@tanstack/react-router";
import styles from "../../styles/admin.css?url";
import { percent } from "../plots";
import { STATUSES, why } from "./game";
import {
  Act,
  chartName,
  Failed,
  Panel,
  Player,
  searching,
  Table,
  Tile,
  Tiles,
  tag,
  useAdmin,
  when,
} from "./shared";

// a clock that stood still gives no number
const rate = (value: number | null) => (value === null ? "none" : `${value.toFixed(3)}×`);

function Listed({ title, list }: { title: string; list: string }) {
  return (
    list && (
      <div>
        <p className="meta">{title}</p>
        <pre>{list.replaceAll(",", "\n")}</pre>
      </div>
    )
  );
}

// `bare` leaves out what the replay's own page says over its player
export function FoundReplay({ typed, bare }: { typed: string; bare?: boolean }) {
  const { data, error, again } = useAdmin("replay", `q=${encodeURIComponent(typed)}`);
  if (error) return <Failed error={error} />;
  if (data === undefined) return null;
  if (!data) return <p className="meta">No replay has this sha256.</p>;
  const { header, clocks, signer } = data;
  return (
    <div className="admin-found">
      {!bare && (
        <h3>
          {chartName(data.song, data.level)}{" "}
          <span className="admin-judged">
            <i style={{ background: STATUSES[data.status] }} />
            {data.status}
          </span>
        </h3>
      )}
      {data.status !== "verified" && data.result && <p className="warning">{why(data)}</p>}
      <p className="admin-acts">
        {!bare && (
          <Link to="/replays/$id" params={{ id: data.sha256 }}>
            Watch
          </Link>
        )}
        <Player id={data.player}>{tag(data)}</Player>
        <Link to="/admin" search={searching(`sha256:=${data.sha256}`)}>
          Logs
        </Link>
        <span>sent {when(data.created)}</span>
      </p>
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
        columns={[
          { name: "Played with", of: ([what]) => what },
          { name: "", of: ([, value]) => value },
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
          <pre>{JSON.stringify(data.result, null, 2)}</pre>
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

// under a replay's player, on a page without /admin's sheet
export function ReplayPanel({ id }: { id: string }) {
  return (
    <div className="admin admin-replay">
      <link rel="stylesheet" href={styles} precedence="default" />
      <Panel title="Admin">
        <FoundReplay typed={id} bare />
      </Panel>
    </div>
  );
}
