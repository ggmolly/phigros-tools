import {
  Button,
  Header,
  HeaderIcon,
  HeaderLine,
  HeaderNote,
  HeaderTitle,
  Play,
  Plus,
} from "../../../src";
import type { Values } from "../../controls";

export const about = "The title of a part of a page, a line, and what there's to say at its end.";

export const controls = { title: "Songs", note: "12 of them", icon: true } as const;

export function Sandbox({ title, note, icon }: Values<typeof controls>) {
  return (
    <Header>
      {icon && (
        <HeaderIcon>
          <Play />
        </HeaderIcon>
      )}
      <HeaderTitle>{title}</HeaderTitle>
      <HeaderLine />
      <HeaderNote>{note}</HeaderNote>
    </Header>
  );
}

export function WithAButton() {
  return (
    <Header>
      <HeaderTitle>Rooms</HeaderTitle>
      <HeaderLine />
      <Button className="min-h-8">
        <Plus className="size-5" />
        New
      </Button>
    </Header>
  );
}

export function OfEachLevel() {
  return (
    <div className="grid gap-4">
      <HeaderTitle level={1} className="text-4xl">
        The page
      </HeaderTitle>
      <HeaderTitle>A part of it</HeaderTitle>
      <HeaderTitle level={3} className="text-lg">
        A part of that one
      </HeaderTitle>
    </div>
  );
}
