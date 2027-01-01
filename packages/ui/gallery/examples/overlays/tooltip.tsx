import { useState } from "react";
import {
  Button,
  ButtonLink,
  Dialog,
  DialogClose,
  DialogHead,
  DialogTitle,
  Field,
  FieldLabel,
  Input,
  List,
  ListItem,
  Retry,
  SideButton,
  Star,
  Tooltip,
  Upload,
} from "../../../src";
import type { Values } from "../../controls";
import { SONGS } from "../../data";

export const about =
  "A few words above a control while the mouse is on it or the keyboard reaches it. Touch screens never show it, so it only holds what a player can miss.";

export const controls = {
  text: "Plays that count for your RKS",
  button: "Ranked",
} as const;

export function Sandbox({ text, button }: Values<typeof controls>) {
  return (
    <div className="flex justify-center">
      <Tooltip text={text}>
        <Button>{button}</Button>
      </Tooltip>
    </div>
  );
}

export function WithAnIcon() {
  const [starred, setStarred] = useState(false);
  const star = starred ? "Remove from favorites" : "Add to favorites";
  return (
    <div className="flex flex-wrap gap-2">
      <Tooltip labels text={star}>
        <SideButton aria-label={star} onClick={() => setStarred(!starred)}>
          <Star className={starred ? "fill-current" : ""} />
        </SideButton>
      </Tooltip>
      <Tooltip labels text="Play again">
        <SideButton aria-label="Play again">
          <Retry />
        </SideButton>
      </Tooltip>
    </div>
  );
}

export function InAList() {
  return (
    <List className="mx-8">
      {SONGS.map(({ name, composer, level }) => (
        <ListItem key={name} className="flex items-center justify-between gap-4 px-4 py-2 sm:px-6">
          <span className="upright text-lg">{name}</span>
          <Tooltip text={`${name} by ${composer}, chart constant ${level}`}>
            <ButtonLink href="https://phigros.tools" look="glass" className="upright shrink-0">
              IN {Math.floor(level)}
            </ButtonLink>
          </Tooltip>
        </ListItem>
      ))}
    </List>
  );
}

export function OnAnInput() {
  return (
    <Field>
      <FieldLabel>Room password</FieldLabel>
      <Tooltip text="Matches of a room with a password aren't kept">
        <Input name="password" autoComplete="off" />
      </Tooltip>
    </Field>
  );
}

export function UnderTheButton() {
  return (
    <div className="flex justify-end">
      <Tooltip
        text="The replay goes to the leaderboard of its chart once the server has judged it"
        className="[position-area:block-end]"
      >
        <Button>
          <Upload className="size-5" />
          Send replay
        </Button>
      </Tooltip>
    </div>
  );
}

export function InADialog() {
  const [shown, setShown] = useState(false);
  return (
    <>
      <Button onClick={() => setShown(true)} className="justify-self-start">
        Install mod
      </Button>
      <Dialog modal={shown} onClose={() => setShown(false)}>
        <DialogHead>
          <DialogTitle>Install Hit Counter</DialogTitle>
          <DialogClose aria-label="Close" />
        </DialogHead>
        <Tooltip text="Its author signed this release">
          <Button onClick={() => setShown(false)} className="justify-self-end">
            Install
          </Button>
        </Tooltip>
      </Dialog>
    </>
  );
}
