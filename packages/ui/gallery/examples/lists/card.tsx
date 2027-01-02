import { Button, Card, CardBody, CardLink, CardMedia, Cards, HeaderTitle } from "../../../src";
import type { Values } from "../../controls";
import { SONGS } from "../../data";

export const about =
  "What something shows beside what's said of it. The link of its title takes the whole card.";

export const controls = { title: "Glaciaxion", text: "By SunsetRay", picture: true } as const;

export function Sandbox({ title, text, picture }: Values<typeof controls>) {
  return (
    <Card>
      {picture && (
        <CardMedia>
          <img src={SONGS[0]?.cover} alt="" className="aspect-video w-full object-cover" />
        </CardMedia>
      )}
      <CardBody>
        <HeaderTitle level={3}>
          <CardLink href="https://phigros.tools">{title}</CardLink>
        </HeaderTitle>
        <p className="text-dim">{text}</p>
      </CardBody>
    </Card>
  );
}

export function SideBySide() {
  return (
    <Cards className="grid-cols-[repeat(auto-fit,minmax(min(100%,16rem),1fr))]">
      {SONGS.map(({ name, composer, cover }) => (
        <li key={name}>
          <Card>
            <CardMedia>
              <img src={cover} alt="" className="aspect-video w-full object-cover" />
            </CardMedia>
            <CardBody>
              <HeaderTitle level={3}>
                <CardLink href="https://phigros.tools">{name}</CardLink>
              </HeaderTitle>
              <p className="text-dim">{composer}</p>
            </CardBody>
          </Card>
        </li>
      ))}
    </Cards>
  );
}

export function WithAButtonOfItsOwn() {
  return (
    <Card>
      <CardBody>
        <HeaderTitle level={3}>
          <CardLink href="https://phigros.tools">A mod</CardLink>
        </HeaderTitle>
        <p className="text-dim">The button is over the link of the card.</p>
        <div className="relative z-1 justify-self-start">
          <Button>Install</Button>
        </div>
      </CardBody>
    </Card>
  );
}
