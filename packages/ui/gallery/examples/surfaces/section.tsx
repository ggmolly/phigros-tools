import { useState } from "react";
import { Button, List, ListItem, ListRow, Plus, Section, Segment, Segments } from "../../../src";
import type { Values } from "../../controls";
import { SONGS } from "../../data";

export const about = "A part of a page on its glass, under its title.";

export const controls = { title: "Songs", note: "4 of them", button: true } as const;

export function Sandbox({ title, note, button }: Values<typeof controls>) {
  return (
    <Section
      title={title}
      note={note}
      end={
        button && (
          <Button look="glass" className="min-h-8">
            <Plus className="size-5" />
            New
          </Button>
        )
      }
    >
      <p>What the section is about.</p>
    </Section>
  );
}

export function WithAFilter() {
  const [hard, setHard] = useState(false);
  const songs = SONGS.filter((song) => !hard || song.level >= 15);
  return (
    <Section
      title="Songs"
      note={songs.length}
      end={
        <Segments aria-label="Level">
          <Segment checked={!hard} onChange={() => setHard(false)}>
            All
          </Segment>
          <Segment checked={hard} onChange={() => setHard(true)}>
            15 and up
          </Segment>
        </Segments>
      }
    >
      <List className="mx-6">
        {songs.map((song) => (
          <ListItem key={song.name}>
            <ListRow>{song.name}</ListRow>
          </ListItem>
        ))}
      </List>
    </Section>
  );
}

export function WithoutATitle() {
  return (
    <Section aria-label="About">
      <p className="text-dim">Only the glass. Its aria-label names it to a screen reader.</p>
    </Section>
  );
}
