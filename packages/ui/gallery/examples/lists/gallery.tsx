import { useState } from "react";
import {
  Dialog,
  DialogClose,
  DialogHead,
  DialogTitle,
  Gallery,
  GalleryButton,
  GalleryCaption,
  GalleryLink,
} from "../../../src";
import type { Values } from "../../controls";
import { SONGS } from "../../data";

export const about = "Pictures side by side, as many as there's room for.";

export const controls = { pictures: { min: 1, max: 12, value: 6 } } as const;

export function Sandbox({ pictures }: Values<typeof controls>) {
  return (
    <Gallery>
      {Array.from({ length: pictures }, (_, index) => {
        const song = SONGS[index % SONGS.length];
        return (
          <li key={index}>
            <GalleryButton>
              <img src={song?.cover} alt={song?.name} />
            </GalleryButton>
          </li>
        );
      })}
    </Gallery>
  );
}

export function WithCaptions() {
  return (
    <Gallery>
      {SONGS.map(({ name, composer, cover }) => (
        <li key={name}>
          <GalleryLink href="https://phigros.tools">
            <img src={cover} alt="" />
            <GalleryCaption>
              <span>{name}</span>
              <span className="text-dim text-sm">{composer}</span>
            </GalleryCaption>
          </GalleryLink>
        </li>
      ))}
    </Gallery>
  );
}

export function OpeningOne() {
  const [shown, setShown] = useState(false);
  const [song, setSong] = useState(SONGS[0]);
  return (
    <>
      <Gallery className="grid-cols-4">
        {SONGS.map((each) => (
          <li key={each.name}>
            <GalleryButton
              onClick={() => {
                setSong(each);
                setShown(true);
              }}
            >
              <img src={each.cover} alt={each.name} />
            </GalleryButton>
          </li>
        ))}
      </Gallery>
      <Dialog modal={shown} onClose={() => setShown(false)} className="w-200">
        <DialogHead>
          <DialogTitle>{song?.name}</DialogTitle>
          <DialogClose aria-label="Close" />
        </DialogHead>
        <img src={song?.cover} alt="" className="w-full" />
      </Dialog>
    </>
  );
}
