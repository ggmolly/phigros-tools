import { useState } from "react";
import {
  Carousel,
  CarouselCard,
  CarouselLink,
  ChevronLeft,
  ChevronRight,
  StepButton,
} from "../../../src";
import type { Values } from "../../controls";
import { SONGS } from "../../data";

export const about =
  "Slanted cards to drag, one open in the middle. The arrow keys go through them too.";

export const controls = { height: { min: 120, max: 320, step: 10, value: 240 } } as const;

export function Sandbox({ height }: Values<typeof controls>) {
  const [index, setIndex] = useState(1);
  return (
    <Carousel aria-label="Songs" index={index} onIndexChange={setIndex} style={{ height }}>
      {SONGS.map(({ name, cover }, at) => (
        <CarouselCard key={name} open={at === index} onClick={() => setIndex(at)}>
          <img src={cover} alt={name} />
        </CarouselCard>
      ))}
    </Carousel>
  );
}

export function Links() {
  const [index, setIndex] = useState(1);
  return (
    <Carousel aria-label="Songs" index={index} onIndexChange={setIndex} className="h-48">
      {SONGS.map(({ name, cover }, at) => (
        <CarouselLink
          key={name}
          href="https://phigros.tools"
          open={at === index}
          onClick={(event) => {
            if (at === index) return;
            event.preventDefault();
            setIndex(at);
          }}
        >
          <img src={cover} alt={name} />
        </CarouselLink>
      ))}
    </Carousel>
  );
}

export function WithItsSong() {
  const [index, setIndex] = useState(0);
  const song = SONGS[index];
  return (
    <div className="grid gap-4">
      <Carousel aria-label="Songs" index={index} onIndexChange={setIndex} className="h-48">
        {SONGS.map(({ name, cover }, at) => (
          <CarouselCard key={name} open={at === index} onClick={() => setIndex(at)}>
            <img src={cover} alt={name} />
          </CarouselCard>
        ))}
      </Carousel>
      <div className="flex items-center justify-center gap-4">
        <StepButton
          aria-label="Previous"
          disabled={index === 0}
          onClick={() => setIndex(index - 1)}
        >
          <ChevronLeft />
        </StepButton>
        <p className="w-40 text-center">
          <span className="block text-xl">{song?.name}</span>
          <span className="text-dim">{song?.composer}</span>
        </p>
        <StepButton
          aria-label="Next"
          disabled={index === SONGS.length - 1}
          onClick={() => setIndex(index + 1)}
        >
          <ChevronRight />
        </StepButton>
      </div>
    </div>
  );
}
