import { useState } from "react";
import {
  Button,
  Checkbox,
  Cross,
  Panel,
  PanelActions,
  PanelBody,
  PanelFold,
  PanelHead,
  PanelToggle,
  Play,
  Stat,
  StatLabel,
  Stats,
  StatValue,
} from "../../../src";
import type { Values } from "../../controls";
import { SONGS } from "../../data";

export const about = "A titled box that can fold, with room for buttons beside its title.";

export const controls = {
  title: "Replay of Igallta",
  text: "Played on a tablet, with every note hit but one.",
  button: true,
} as const;

export function Sandbox({ title, text, button }: Values<typeof controls>) {
  return (
    <Panel>
      <PanelFold open>
        <PanelToggle>{title}</PanelToggle>
        <PanelBody>{text}</PanelBody>
      </PanelFold>
      {button && (
        <PanelActions>
          <Button>Watch</Button>
        </PanelActions>
      )}
    </Panel>
  );
}

export function AlwaysOpen() {
  return (
    <Panel>
      <PanelHead>
        <h3>Best play</h3>
      </PanelHead>
      <PanelActions>
        <Button look="glass" aria-label="Watch the best play">
          <Play className="size-5" />
        </Button>
      </PanelActions>
      <PanelBody>
        <Stats>
          <Stat>
            <StatLabel>Score</StatLabel>
            <StatValue>998,412</StatValue>
          </Stat>
          <Stat>
            <StatLabel>Accuracy</StatLabel>
            <StatValue>99.74%</StatValue>
          </Stat>
        </Stats>
      </PanelBody>
    </Panel>
  );
}

export function FiltersToClear() {
  const [levels, setLevels] = useState<string[]>(["IN"]);
  return (
    <Panel>
      <PanelFold>
        <PanelToggle>
          Filters
          <span className="ms-auto text-base text-dim">{levels.join(", ")}</span>
        </PanelToggle>
        <PanelBody className="flex flex-wrap gap-6">
          {["EZ", "HD", "IN", "AT"].map((level) => (
            <Checkbox
              key={level}
              checked={levels.includes(level)}
              onChange={(event) =>
                setLevels(
                  event.currentTarget.checked
                    ? [...levels, level]
                    : levels.filter((other) => other !== level),
                )
              }
            >
              {level}
            </Checkbox>
          ))}
        </PanelBody>
      </PanelFold>
      <PanelActions>
        <Button look="glass" aria-label="Clear the filters" onClick={() => setLevels([])}>
          <Cross className="size-5" />
        </Button>
      </PanelActions>
    </Panel>
  );
}

export function FollowedByThePage() {
  const [open, setOpen] = useState(false);
  return (
    <div className="grid gap-3">
      <Panel>
        <PanelFold onToggle={(event) => setOpen(event.currentTarget.open)}>
          <PanelToggle>Players in the room</PanelToggle>
          <PanelBody>
            <ul className="grid gap-1">
              <li>ggmolly</li>
              <li>srxomoiden</li>
            </ul>
          </PanelBody>
        </PanelFold>
      </Panel>
      <p className="text-dim">{open ? "The room is updated live." : "The room is paused."}</p>
    </div>
  );
}

export function OfAnotherColor() {
  return (
    <Panel>
      <PanelFold open>
        <PanelToggle className="plate-in hover:text-white hover:before:shadow-glow">
          {SONGS[3]?.name}
        </PanelToggle>
        <PanelBody className="bg-in/25">A song that can't be played in this room.</PanelBody>
      </PanelFold>
    </Panel>
  );
}
