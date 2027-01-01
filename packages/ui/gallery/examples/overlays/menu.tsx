import { useState } from "react";
import {
  ArrowDown,
  Button,
  Cross,
  Dialog,
  DialogActions,
  DialogText,
  DialogTitle,
  Ellipsis,
  Eye,
  Menu,
  MenuButton,
  MenuCheck,
  MenuEnd,
  MenuItem,
  MenuLink,
  MenuList,
  MenuSeparator,
  PlaySolid,
  Star,
  Upload,
} from "../../../src";
import type { Values } from "../../controls";
import { SONGS } from "../../data";

export const about =
  "A button that opens a list of things to do. The arrow keys go through them, and a letter jumps to the next one that starts with it.";

export const controls = {
  label: "Replay",
  look: ["glass", "white", "danger"],
  icons: true,
  shortcuts: true,
  disabled: false,
} as const;

export function Sandbox({ label, look, icons, shortcuts, disabled }: Values<typeof controls>) {
  return (
    <div>
      <Menu>
        <MenuButton look={look}>
          {label}
          <ArrowDown className="size-5" />
        </MenuButton>
        <MenuList>
          <MenuItem>
            {icons && <PlaySolid className="size-5" />}
            Watch
            {shortcuts && <MenuEnd>W</MenuEnd>}
          </MenuItem>
          <MenuItem disabled={disabled}>
            {icons && <Upload className="size-5" />}
            Export
            {shortcuts && <MenuEnd>Ctrl E</MenuEnd>}
          </MenuItem>
          <MenuSeparator />
          <MenuItem look="danger">
            {icons && <Cross className="size-5" />}
            Delete
            {shortcuts && <MenuEnd>Del</MenuEnd>}
          </MenuItem>
        </MenuList>
      </Menu>
    </div>
  );
}

export function OfASong() {
  const [done, setDone] = useState("");
  return (
    <div className="grid gap-3">
      {SONGS.slice(0, 2).map(({ name, composer }) => (
        <div key={name} className="flex items-center gap-4">
          <span className="text-xl">{name}</span>
          <span className="text-dim">{composer}</span>
          <Menu>
            <MenuButton look="glass" aria-label={`Actions for ${name}`} className="ms-auto px-4">
              <Ellipsis />
            </MenuButton>
            <MenuList className="[position-area:block-end_span-inline-start]">
              <MenuItem onClick={() => setDone(`${name} is a favorite`)}>
                <Star className="size-5" />
                Add to favorites
              </MenuItem>
              <MenuLink href="#carousel">
                <Eye className="size-5" />
                See the leaderboard
              </MenuLink>
            </MenuList>
          </Menu>
        </div>
      ))}
      <span role="status">{done}</span>
    </div>
  );
}

export function WithThingsToTurnOn() {
  const [shown, setShown] = useState(["Score", "Accuracy"]);
  const toggle = (name: string) =>
    setShown(shown.includes(name) ? shown.filter((other) => other !== name) : [...shown, name]);
  return (
    <div className="flex items-center gap-4">
      <Menu>
        <MenuButton look="glass">Columns</MenuButton>
        <MenuList>
          {["Score", "Accuracy", "Combo", "Date"].map((name) => (
            <MenuCheck key={name} checked={shown.includes(name)} onClick={() => toggle(name)}>
              {name}
            </MenuCheck>
          ))}
        </MenuList>
      </Menu>
      <span>{shown.join(", ")}</span>
    </div>
  );
}

export function ThatAsksFirst() {
  const [asked, setAsked] = useState(false);
  const close = () => setAsked(false);
  return (
    <div>
      <Menu>
        <MenuButton>Autoplay mod</MenuButton>
        <MenuList>
          <MenuItem>Update</MenuItem>
          <MenuItem>Turn off</MenuItem>
          <MenuSeparator />
          <MenuItem look="danger" onClick={() => setAsked(true)}>
            Remove
          </MenuItem>
        </MenuList>
      </Menu>
      <Dialog modal={asked} onClose={close}>
        <DialogTitle>Remove the mod</DialogTitle>
        <DialogText>Its settings are removed with it.</DialogText>
        <DialogActions>
          <Button look="glass" onClick={close}>
            Cancel
          </Button>
          <Button look="danger" onClick={close}>
            Remove
          </Button>
        </DialogActions>
      </Dialog>
    </div>
  );
}
