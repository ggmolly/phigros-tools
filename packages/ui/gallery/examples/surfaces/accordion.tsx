import { useState } from "react";
import {
  Accordion,
  Button,
  FieldLabel,
  Input,
  Panel,
  PanelBody,
  PanelFold,
  PanelToggle,
  Plate,
  Setting,
  Switch,
} from "../../../src";
import type { Values } from "../../controls";
import { SONGS } from "../../data";

export const about = "Panels one under the other, all free to open or only one at a time.";

export const controls = { single: true, title: "Can I play with a controller?" } as const;

export function Sandbox({ single, title }: Values<typeof controls>) {
  return (
    <Accordion single={single} aria-label="Questions">
      <Panel>
        <PanelFold open>
          <PanelToggle>{title}</PanelToggle>
          <PanelBody>Yes, once it's connected to the device before the game starts.</PanelBody>
        </PanelFold>
      </Panel>
      <Panel>
        <PanelFold>
          <PanelToggle>Where are my replays kept?</PanelToggle>
          <PanelBody>
            On the device, and on your profile for the best play of each chart when sync is on.
          </PanelBody>
        </PanelFold>
      </Panel>
      <Panel>
        <PanelFold>
          <PanelToggle>Does a modded play count?</PanelToggle>
          <PanelBody>A play with a modifier that makes it easier isn't ranked.</PanelBody>
        </PanelFold>
      </Panel>
    </Accordion>
  );
}

export function SongsWithTheirCharts() {
  return (
    <Accordion single aria-label="Songs">
      {SONGS.map((song) => (
        <Panel key={song.name}>
          <PanelFold>
            <PanelToggle>
              {song.name}
              <Plate className="ms-auto shrink-0 plate-in">IN {song.level}</Plate>
            </PanelToggle>
            <PanelBody className="flex items-center gap-4">
              <img src={song.cover} alt="" className="w-32" />
              <p>
                <span className="text-dim">Composer</span>
                <br />
                {song.composer}
              </p>
            </PanelBody>
          </PanelFold>
        </Panel>
      ))}
    </Accordion>
  );
}

export function WithHeadings() {
  return (
    <Accordion aria-labelledby="changes">
      <h3 id="changes" className="text-2xl">
        Changes
      </h3>
      <Panel>
        <PanelFold open>
          <PanelToggle>
            <h4>Version 2.4</h4>
          </PanelToggle>
          <PanelBody>
            <ul className="list-disc ps-5">
              <li>Rooms remember the last song that was played.</li>
              <li>Replays can be watched at half speed.</li>
            </ul>
          </PanelBody>
        </PanelFold>
      </Panel>
      <Panel>
        <PanelFold>
          <PanelToggle>
            <h4>Version 2.3</h4>
          </PanelToggle>
          <PanelBody>Friends can send each other a replay to beat.</PanelBody>
        </PanelFold>
      </Panel>
    </Accordion>
  );
}

export function OneInsideAnother() {
  return (
    <Accordion single aria-label="Mods">
      <Panel>
        <PanelFold open>
          <PanelToggle>Hit sounds</PanelToggle>
          <PanelBody className="grid gap-4">
            <Setting>
              <FieldLabel className="me-auto">Play them on holds</FieldLabel>
              <Switch defaultChecked />
            </Setting>
            <Panel>
              <PanelFold>
                <PanelToggle>Advanced</PanelToggle>
                <PanelBody>
                  <Input aria-label="Folder of the sounds" defaultValue="sounds/soft" />
                </PanelBody>
              </PanelFold>
            </Panel>
          </PanelBody>
        </PanelFold>
      </Panel>
      <Panel>
        <PanelFold>
          <PanelToggle>Song preview</PanelToggle>
          <PanelBody>It starts at the chorus of the song picked.</PanelBody>
        </PanelFold>
      </Panel>
    </Accordion>
  );
}

export function OpenedTogether() {
  const [opened, setOpened] = useState(new Set<string>());
  const all = opened.size === 3;
  return (
    <Accordion aria-label="Rooms">
      <Button
        look="glass"
        aria-expanded={all}
        onClick={() => setOpened(new Set(all ? [] : ["Warmup", "Finals", "Practice"]))}
        className="mx-2 justify-self-end"
      >
        {all ? "Close all" : "Open all"}
      </Button>
      {["Warmup", "Finals", "Practice"].map((room, index) => (
        <Panel key={room}>
          <PanelFold
            open={opened.has(room)}
            onToggle={(event) => {
              const { open } = event.currentTarget;
              setOpened((before) => {
                const after = new Set(before);
                if (open) after.add(room);
                else after.delete(room);
                return after;
              });
            }}
          >
            <PanelToggle>{room}</PanelToggle>
            <PanelBody>Playing {SONGS[index]?.name}</PanelBody>
          </PanelFold>
        </Panel>
      ))}
    </Accordion>
  );
}
