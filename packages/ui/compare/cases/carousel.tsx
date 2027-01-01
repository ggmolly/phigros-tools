import { useState } from "react";
import { Carousel, CarouselCard } from "../../src";
import { SONGS } from "../songs";

export default function CarouselCase() {
  const [index, setIndex] = useState(0);
  return (
    <Carousel index={index} onIndexChange={setIndex} aria-label="Songs" className="my-4">
      {SONGS.map(([name, , id], at) => (
        <CarouselCard key={id} open={at === index} onClick={() => setIndex(at)}>
          <img src={`/covers/${id}.avif`} alt={name} />
        </CarouselCard>
      ))}
    </Carousel>
  );
}
