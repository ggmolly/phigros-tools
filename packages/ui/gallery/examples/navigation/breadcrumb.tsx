import { useState } from "react";
import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbPage, Users } from "../../../src";
import type { Values } from "../../controls";
import { SONGS } from "../../data";

export const about = "The way from the first page down to the one shown, to go back up it.";

export const controls = { first: "Charts", second: "Single", page: "Glaciaxion" } as const;

export function Sandbox({ first, second, page }: Values<typeof controls>) {
  return (
    <Breadcrumb aria-label="Breadcrumb">
      <BreadcrumbLink href="#breadcrumb">{first}</BreadcrumbLink>
      <BreadcrumbLink href="#breadcrumb">{second}</BreadcrumbLink>
      <BreadcrumbPage>{page}</BreadcrumbPage>
    </Breadcrumb>
  );
}

export function AboveATitle() {
  return (
    <div className="grid gap-1">
      <Breadcrumb aria-label="Mod">
        <BreadcrumbLink href="#breadcrumb">Mods</BreadcrumbLink>
        <BreadcrumbLink href="#breadcrumb">ggmolly</BreadcrumbLink>
        <BreadcrumbPage>Replay viewer</BreadcrumbPage>
      </Breadcrumb>
      <h3 className="text-3xl">Replay viewer</h3>
    </div>
  );
}

export function WithButtons() {
  const [song, setSong] = useState("Credits");
  return (
    <div className="grid gap-4">
      <Breadcrumb aria-label="Replays">
        {song ? (
          <>
            <BreadcrumbItem>
              <button type="button" onClick={() => setSong("")}>
                Replays
              </button>
            </BreadcrumbItem>
            <BreadcrumbPage>{song}</BreadcrumbPage>
          </>
        ) : (
          <BreadcrumbPage>Replays</BreadcrumbPage>
        )}
      </Breadcrumb>
      {song ? (
        <p>No replay of {song} yet</p>
      ) : (
        <div className="flex flex-wrap gap-4">
          {SONGS.map(({ name }) => (
            <button
              key={name}
              type="button"
              onClick={() => setSong(name)}
              className="min-h-6 cursor-pointer hover:text-glow focus-visible:outline-2 focus-visible:outline-glow"
            >
              {name}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function WithALongTrail() {
  return (
    <Breadcrumb aria-label="Match" className="max-w-sm text-base">
      <BreadcrumbLink href="#breadcrumb">
        <Users className="me-2 inline" />
        Tournaments
      </BreadcrumbLink>
      <BreadcrumbLink href="#breadcrumb">Winter cup of the Phigros++ community 2027</BreadcrumbLink>
      <BreadcrumbLink href="#breadcrumb">Quarterfinals</BreadcrumbLink>
      <BreadcrumbLink href="#breadcrumb">Match 3</BreadcrumbLink>
      <BreadcrumbPage>DistortedFate.Sakuzyo.InstrumentalAndExtendedVersion</BreadcrumbPage>
    </Breadcrumb>
  );
}
