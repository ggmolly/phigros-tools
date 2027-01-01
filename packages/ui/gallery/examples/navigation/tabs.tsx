import { useState } from "react";
import { Empty, List, ListItem, ListRow, Play, Tab, TabLink, Tabs } from "../../../src";
import type { Values } from "../../controls";
import { SONGS } from "../../data";

export const about = "The strip of the pages to go to, or of the parts of one.";

export const controls = { first: "Rooms", second: "Friends", third: "Tournaments" } as const;

export function Sandbox({ first, second, third }: Values<typeof controls>) {
  const [open, setOpen] = useState(0);
  return (
    <Tabs aria-label="Pages">
      {[first, second, third].map((name, index) => (
        <Tab key={index} aria-current={index === open} onClick={() => setOpen(index)}>
          {name}
        </Tab>
      ))}
    </Tabs>
  );
}

export function WithWhatTheyShow() {
  const [open, setOpen] = useState("Songs");
  return (
    <div className="grid gap-5">
      <Tabs aria-label="Songs and plays">
        {["Songs", "Plays"].map((name) => (
          <Tab key={name} aria-current={name === open} onClick={() => setOpen(name)}>
            {name}
          </Tab>
        ))}
      </Tabs>
      {open === "Songs" ? (
        <List className="mx-8">
          {SONGS.map(({ name }) => (
            <ListItem key={name}>
              <ListRow>{name}</ListRow>
            </ListItem>
          ))}
        </List>
      ) : (
        <Empty>
          <Play />
          No play yet
        </Empty>
      )}
    </div>
  );
}

export function Links() {
  return (
    <Tabs aria-label="Site">
      <TabLink href="#tabs" aria-current="page">
        Home
      </TabLink>
      <TabLink href="https://phigros.tools">Songs</TabLink>
      <TabLink href="https://docs.phigros.tools">Docs</TabLink>
    </Tabs>
  );
}
