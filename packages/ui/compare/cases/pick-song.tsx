import { useState } from "react";
import {
  ArrowLeft,
  Backdrop,
  Choice,
  ChoiceGroup,
  Cover,
  EdgeButton,
  HeaderTitle,
  Input,
  List,
  ListItem,
  ListRow,
  Search,
  Segment,
  Segments,
} from "../../src";
import { SONGS } from "../songs";

const SORTS = ["Name", "Level", "Recent"] as const;
const LEVELS = [
  ["EZ", "plate-ez"],
  ["HD", "plate-hd"],
  ["IN", "plate-in"],
] as const;

export default function PickSong() {
  const [words, setWords] = useState("");
  const [sort, setSort] = useState<(typeof SORTS)[number]>("Name");
  const [picked, setPicked] = useState<string>("Igallta.SeURa IN");
  const songs = SONGS.filter(([name, composer]) =>
    `${name} ${composer}`.toLowerCase().includes(words.toLowerCase()),
  ).sort((a, b) => (sort === "Level" ? b[3] - a[3] : a[0].localeCompare(b[0])));
  return (
    <div className="relative isolate h-135 overflow-hidden bg-black/60">
      <Backdrop src="/covers/Glaciaxion.SunsetRay.avif" />
      <div className="flex items-center gap-5">
        <EdgeButton aria-label="Back">
          <ArrowLeft />
        </EdgeButton>
        <HeaderTitle>Pick a song</HeaderTitle>
      </div>
      <div className="mx-auto mt-4 grid w-3/4 gap-4">
        <div className="flex gap-4">
          <div className="relative flex-1">
            <Search className="absolute start-3 top-2.5 size-5 text-dim" />
            <Input
              type="search"
              value={words}
              onChange={(event) => setWords(event.currentTarget.value)}
              placeholder="Song or composer"
              aria-label="Song or composer"
              className="ps-10"
            />
          </div>
          <Segments aria-label="Sort by">
            {SORTS.map((each) => (
              <Segment key={each} checked={each === sort} onChange={() => setSort(each)}>
                {each}
              </Segment>
            ))}
          </Segments>
        </div>
        <ChoiceGroup aria-label="Songs">
          <List>
            {songs.map(([name, composer, id]) => (
              <ListItem key={id} className="has-checked:bg-white/30">
                <ListRow className="gap-3">
                  <Cover className="-ms-6 h-12 w-24">
                    <img src={`/covers/${id}.avif`} alt="" />
                  </Cover>
                  <span className="min-w-0 flex-1 leading-tight">
                    <span className="block text-lg">{name}</span>
                    <span className="text-dim text-sm">{composer}</span>
                  </span>
                  {LEVELS.map(([level, plate]) => (
                    <Choice
                      key={level}
                      aria-label={`${name}, ${level}`}
                      checked={picked === `${id} ${level}`}
                      onChange={() => setPicked(`${id} ${level}`)}
                      className={`${plate} min-h-9 min-w-14 px-2`}
                    >
                      {level}
                    </Choice>
                  ))}
                </ListRow>
              </ListItem>
            ))}
          </List>
        </ChoiceGroup>
      </div>
    </div>
  );
}
