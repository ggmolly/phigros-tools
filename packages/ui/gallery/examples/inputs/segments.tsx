import { useState } from "react";
import { Play, Segment, Segments, Trophy, Users } from "../../../src";
import type { Values } from "../../controls";

export const about =
  "A few choices side by side, one of them picked. The arrow keys go through them.";

export const controls = { first: "Date", second: "Score", third: "Name" } as const;

export function Sandbox({ first, second, third }: Values<typeof controls>) {
  const [picked, setPicked] = useState(0);
  return (
    <Segments aria-label="Sort by">
      {[first, second, third].map((each, index) => (
        <Segment key={index} checked={index === picked} onChange={() => setPicked(index)}>
          {each}
        </Segment>
      ))}
    </Segments>
  );
}

export function WithIcons() {
  const [view, setView] = useState("Plays");
  const views = [
    { name: "Plays", Icon: Play },
    { name: "Friends", Icon: Users },
    { name: "Trophies", Icon: Trophy },
  ];
  return (
    <Segments aria-label="View" className="justify-self-center">
      {views.map(({ name, Icon }) => (
        <Segment
          key={name}
          aria-label={name}
          title={name}
          checked={name === view}
          onChange={() => setView(name)}
          className="px-7"
        >
          <Icon className="size-5" />
        </Segment>
      ))}
    </Segments>
  );
}

export function EachItsColor() {
  const [level, setLevel] = useState("IN");
  const levels = [
    { name: "EZ", color: "picked-ez" },
    { name: "HD", color: "picked-hd" },
    { name: "IN", color: "picked-in" },
    { name: "AT", color: "picked-at" },
  ];
  return (
    <Segments aria-label="Level">
      {levels.map(({ name, color }) => (
        <Segment
          key={name}
          checked={name === level}
          onChange={() => setLevel(name)}
          className={color}
        >
          {name}
        </Segment>
      ))}
    </Segments>
  );
}

export function OneNotToPick() {
  const [level, setLevel] = useState("IN");
  return (
    <Segments aria-label="Level">
      {["EZ", "HD", "IN", "AT"].map((each) => (
        <Segment
          key={each}
          checked={each === level}
          disabled={each === "AT"}
          onChange={() => setLevel(each)}
        >
          {each}
        </Segment>
      ))}
    </Segments>
  );
}
