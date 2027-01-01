import { Avatar, Plate, Player, PlayerName, PlayerNumber } from "../../src";

export default function PlayerCase() {
  return (
    <Player>
      <Avatar src="/avatars/Introduction.avif" />
      <PlayerName>ggmolly</PlayerName>
      <PlayerNumber>#0042</PlayerNumber>
      <Plate className="plate-in ms-2 text-lg">ADMIN</Plate>
      <Plate className="plate-[#d62f85] text-lg">&lt;3</Plate>
    </Player>
  );
}
