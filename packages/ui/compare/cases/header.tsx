import { Header, HeaderIcon, HeaderLine, HeaderNote, HeaderTitle, Play } from "../../src";

export default function HeaderCase() {
  return (
    <Header>
      <HeaderIcon>
        <Play />
      </HeaderIcon>
      <HeaderTitle>Songs</HeaderTitle>
      <HeaderLine />
      <HeaderNote>12 of them</HeaderNote>
    </Header>
  );
}
