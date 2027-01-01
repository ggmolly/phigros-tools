import { useState } from "react";
import {
  ArrowDown,
  Button,
  Checkbox,
  Ellipsis,
  Field,
  FieldLabel,
  Input,
  Menu,
  MenuButton,
  MenuItem,
  MenuList,
  Overlay,
  OverlayButton,
  OverlayClose,
  OverlayPanel,
  Segment,
  Segments,
  Sliders,
  Upload,
} from "../../../src";
import type { Values } from "../../controls";
import { SONGS } from "../../data";

export const about =
  "A button that opens a panel beside it, with anything inside. Escape or a click elsewhere closes it.";

export const controls = {
  label: "Export",
  text: "The replay is saved as a video with its song and hit sounds.",
  look: ["glass", "white", "danger"],
  side: ["below", "above"],
} as const;

export function Sandbox({ label, text, look, side }: Values<typeof controls>) {
  return (
    <div>
      <Overlay>
        <OverlayButton look={look}>{label}</OverlayButton>
        <OverlayPanel
          className={side === "above" ? "w-80 [position-area:block-start_span-inline-end]" : "w-80"}
        >
          <p>{text}</p>
          <OverlayClose className="justify-self-end">OK</OverlayClose>
        </OverlayPanel>
      </Overlay>
    </div>
  );
}

export function WithChoices() {
  const [quality, setQuality] = useState("1080p");
  const [started, setStarted] = useState("");
  return (
    <div className="flex items-center gap-4">
      <Overlay>
        <OverlayButton>
          <Upload className="size-5" />
          Export
        </OverlayButton>
        <OverlayPanel className="w-80">
          <Segments aria-label="Quality">
            {["720p", "1080p", "4K"].map((name) => (
              <Segment key={name} checked={name === quality} onChange={() => setQuality(name)}>
                {name}
              </Segment>
            ))}
          </Segments>
          <Checkbox defaultChecked>Hit sounds</Checkbox>
          <OverlayClose onClick={() => setStarted(`Exporting in ${quality}`)}>Start</OverlayClose>
        </OverlayPanel>
      </Overlay>
      <span role="status">{started}</span>
    </div>
  );
}

export function FilteringSongs() {
  const [hardest, setHardest] = useState(16);
  const [search, setSearch] = useState("");
  const songs = SONGS.filter(
    ({ name, level }) => level <= hardest && name.toLowerCase().includes(search.toLowerCase()),
  );
  return (
    <div className="grid gap-4">
      <div className="flex items-center justify-between gap-4">
        <span role="status">{songs.map(({ name }) => name).join(", ") || "No song"}</span>
        <Overlay>
          <OverlayButton look="glass" aria-label="Filters" className="px-4">
            <Sliders className="size-5" />
          </OverlayButton>
          <OverlayPanel className="w-80 [position-area:block-end_span-inline-start]">
            <Field>
              <FieldLabel>Name</FieldLabel>
              <Input value={search} onChange={(event) => setSearch(event.currentTarget.value)} />
            </Field>
            <Field>
              <FieldLabel>Hardest</FieldLabel>
              <Input
                type="number"
                min={1}
                max={17}
                value={hardest}
                onChange={(event) => setHardest(event.currentTarget.valueAsNumber || 0)}
              />
            </Field>
          </OverlayPanel>
        </Overlay>
      </div>
    </div>
  );
}

export function WithAMenuInside() {
  const [host, setHost] = useState("ggmolly");
  return (
    <div>
      <Overlay>
        <OverlayButton look="glass">
          Room 4821
          <ArrowDown className="size-5" />
        </OverlayButton>
        <OverlayPanel className="w-80">
          {["ggmolly", "Sakuzyo"].map((player) => (
            <div key={player} className="flex items-center gap-3">
              <span>{player}</span>
              <span className="text-dim text-sm">{player === host && "Host"}</span>
              <Menu>
                <MenuButton
                  look="glass"
                  aria-label={`Actions for ${player}`}
                  className="ms-auto px-4"
                >
                  <Ellipsis />
                </MenuButton>
                <MenuList>
                  <MenuItem disabled={player === host} onClick={() => setHost(player)}>
                    Make host
                  </MenuItem>
                  <MenuItem>See the profile</MenuItem>
                </MenuList>
              </Menu>
            </div>
          ))}
          <Button look="danger">Leave the room</Button>
        </OverlayPanel>
      </Overlay>
    </div>
  );
}
