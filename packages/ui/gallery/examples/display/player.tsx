import {
  Avatar,
  List,
  ListButton,
  ListItem,
  Plate,
  Player,
  PlayerName,
  PlayerNumber,
} from "../../../src";
import type { Values } from "../../controls";
import { AVATAR } from "../../data";

export const about = "A player, with their avatar, name, number and roles.";

export const controls = { name: "ggmolly", number: "#0042", avatar: true, role: true } as const;

export function Sandbox({ name, number, avatar, role }: Values<typeof controls>) {
  return (
    <Player className="justify-self-center">
      {avatar && <Avatar src={AVATAR} />}
      <PlayerName>{name}</PlayerName>
      <PlayerNumber>{number}</PlayerNumber>
      {role && <Plate className="plate-in">ADMIN</Plate>}
    </Player>
  );
}

export function Smaller() {
  return (
    <Player>
      <Avatar src={AVATAR} className="size-7" />
      <PlayerName className="text-lg">ggmolly</PlayerName>
      <PlayerNumber className="text-sm">#0042</PlayerNumber>
    </Player>
  );
}

export function WithALongName() {
  return (
    <Player className="w-72 flex-nowrap">
      <Avatar src={AVATAR} />
      <PlayerName>a player whose name never ends</PlayerName>
      <PlayerNumber>#0042</PlayerNumber>
    </Player>
  );
}

export function Friends() {
  return (
    <List className="mx-8">
      {["ggmolly", "Umbrella", "srxomoiden"].map((name, index) => (
        <ListItem key={name}>
          <ListButton>
            <Avatar src={AVATAR} className="size-8" />
            <span className="flex flex-1 flex-wrap justify-between gap-x-4">
              {name}
              <span className={index ? "text-dim" : "text-green"}>
                {index ? "Offline" : "Online"}
              </span>
            </span>
          </ListButton>
        </ListItem>
      ))}
    </List>
  );
}
