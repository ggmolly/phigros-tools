import { useState } from "react";
import { ArrowRight, Button, ButtonLink, PlaySolid, Spinner, Star } from "../../../src";
import type { Values } from "../../controls";

export const about = "Does something at once, white for the main action of a place.";

export const controls = {
  text: "Play",
  look: ["white", "glass", "danger"],
  disabled: false,
} as const;

export function Sandbox({ text, look, disabled }: Values<typeof controls>) {
  return (
    <Button look={look} disabled={disabled} className="justify-self-center">
      {text}
    </Button>
  );
}

export function Looks() {
  return (
    <div className="flex flex-wrap gap-4">
      <Button>Play</Button>
      <Button look="glass">Cancel</Button>
      <Button look="danger">Delete</Button>
    </div>
  );
}

export function WithAnIcon() {
  return (
    <div className="flex flex-wrap gap-4">
      <Button>
        <PlaySolid className="size-4" />
        Play
      </Button>
      <Button look="glass">
        <Star className="size-5" />
        Add to favorites
      </Button>
      <Button look="glass">
        Next
        <ArrowRight className="size-5" />
      </Button>
    </div>
  );
}

export function Sizes() {
  return (
    <div className="flex flex-wrap items-center gap-4">
      <Button className="min-h-7 px-4 text-sm">Small</Button>
      <Button>Default</Button>
      <Button className="min-h-14 px-10 text-xl">Large</Button>
    </div>
  );
}

export function FullWidth() {
  return (
    <div className="grid grid-cols-2 gap-2">
      <Button>Play</Button>
      <Button look="glass">Cancel</Button>
    </div>
  );
}

export function OfAnotherColor() {
  return (
    <div className="flex flex-wrap gap-4">
      <Button className="plate-gold">Claim</Button>
      <Button className="plate-hd text-white">Share</Button>
      <Button className="plate-[#d62f85] text-white">Support</Button>
    </div>
  );
}

export function WhileItWorks() {
  const [working, setWorking] = useState(false);
  const save = () => {
    setWorking(true);
    setTimeout(() => setWorking(false), 1500);
  };
  return (
    <Button disabled={working} onClick={save} className="min-w-36 justify-self-start">
      {working && <Spinner className="size-5">Saving</Spinner>}
      {working ? "Saving" : "Save"}
    </Button>
  );
}

export function AsALink() {
  return (
    <ButtonLink
      href="https://phigros.tools"
      target="_blank"
      rel="noreferrer"
      className="justify-self-start"
    >
      Open phigros.tools
    </ButtonLink>
  );
}
