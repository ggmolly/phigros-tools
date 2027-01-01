import { useEffect, useState } from "react";
import {
  Autocomplete,
  AutocompleteEmpty,
  AutocompleteNote,
  AutocompleteOption,
  Button,
  Cross,
  Field,
  FieldHint,
  FieldLabel,
  Spinner,
} from "../../../src";
import type { Values } from "../../controls";
import { SONGS } from "../../data";

export const about =
  "An input that suggests as one types. The page finds the suggestions, the arrows go through them and Enter picks one.";

export const controls = {
  placeholder: "Search a song",
  none: "No song has this name",
  disabled: false,
} as const;

export function Sandbox({ placeholder, none, disabled }: Values<typeof controls>) {
  const [text, setText] = useState("");
  const found = SONGS.filter(({ name }) => name.toLowerCase().includes(text.toLowerCase()));
  return (
    <Autocomplete
      aria-label="Song"
      placeholder={placeholder}
      disabled={disabled}
      value={text}
      onValueChange={setText}
      className="max-w-96 justify-self-center"
    >
      {found.map(({ name }) => (
        <AutocompleteOption key={name} value={name}>
          {name}
        </AutocompleteOption>
      ))}
      {!found.length && <AutocompleteEmpty>{none}</AutocompleteEmpty>}
    </Autocomplete>
  );
}

export function WithCoversAndNotes() {
  const [text, setText] = useState("");
  const [picked, setPicked] = useState("");
  const found = SONGS.filter(({ name, composer }) =>
    `${name} ${composer}`.toLowerCase().includes(text.toLowerCase()),
  );
  return (
    <div className="grid gap-3">
      <Autocomplete
        type="search"
        aria-label="Song or composer"
        placeholder="Song or composer"
        value={text}
        onValueChange={setText}
        onPick={setPicked}
      >
        {found.map(({ name, composer, cover, level }) => (
          <AutocompleteOption key={name} value={name}>
            <img src={cover} alt="" className="h-9 w-16 object-cover" />
            <span className="grid">
              {name}
              <small className="text-sm opacity-70">{composer}</small>
            </span>
            <AutocompleteNote>{level.toFixed(1)}</AutocompleteNote>
          </AutocompleteOption>
        ))}
        {!found.length && <AutocompleteEmpty>No song found</AutocompleteEmpty>}
      </Autocomplete>
      <p className="text-dim">{picked ? `The room plays ${picked}` : "The room has no song yet"}</p>
    </div>
  );
}

export function InAForm() {
  const [charter, setCharter] = useState("");
  const [sent, setSent] = useState("");
  const found = ["Barbarianerman", "Ctymax", "J.R", "NerSAN", "Rikko", "su1fuR", "百九十八"].filter(
    (name) => name.toLowerCase().includes(charter.toLowerCase()),
  );
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        setSent(String(new FormData(event.currentTarget).get("charter")));
      }}
      className="grid gap-5"
    >
      <Field>
        <FieldLabel>Charter</FieldLabel>
        <Autocomplete name="charter" value={charter} onValueChange={setCharter} required>
          {found.map((name) => (
            <AutocompleteOption key={name} value={name}>
              {name}
            </AutocompleteOption>
          ))}
        </Autocomplete>
        <FieldHint>Any name can be typed, known or not</FieldHint>
      </Field>
      <div className="flex items-center gap-4">
        <Button type="submit">Save</Button>
        <span role="status">{sent && `Saved with ${sent}`}</span>
      </div>
    </form>
  );
}

export function FoundByAServer() {
  const [text, setText] = useState("");
  const [found, setFound] = useState<string[]>();
  useEffect(() => {
    setFound(undefined);
    const answer = setTimeout(() => {
      const players = ["ggmolly#0042", "rin#1177", "rinne#0310", "marin#2048", "srxomoiden#0001"];
      setFound(players.filter((name) => name.includes(text.toLowerCase())));
    }, 600);
    return () => clearTimeout(answer);
  }, [text]);
  return (
    <Field>
      <FieldLabel>Player</FieldLabel>
      <Autocomplete value={text} onValueChange={setText} placeholder="rin">
        {found?.map((name) => (
          <AutocompleteOption key={name} value={name}>
            {name}
          </AutocompleteOption>
        ))}
        {text && !found && (
          <AutocompleteEmpty className="grid place-items-center py-3">
            <Spinner className="size-6">Searching</Spinner>
          </AutocompleteEmpty>
        )}
        {found?.length === 0 && <AutocompleteEmpty>No player has this name</AutocompleteEmpty>}
      </Autocomplete>
    </Field>
  );
}

export function ToAddSeveral() {
  const [text, setText] = useState("");
  const [mods, setMods] = useState(["Hitsounds"]);
  const found = ["Hitsounds", "Combo colors", "Keyboard overlay", "Practice", "Ghost notes"].filter(
    (name) => !mods.includes(name) && name.toLowerCase().includes(text.toLowerCase()),
  );
  const add = (name: string) => {
    setMods([...mods, name]);
    setText("");
  };
  return (
    <div className="grid gap-4">
      <Autocomplete
        aria-label="Add a mod"
        placeholder="Add a mod"
        value={text}
        onValueChange={setText}
        onPick={add}
      >
        {found.map((name) => (
          <AutocompleteOption key={name} value={name}>
            {name}
          </AutocompleteOption>
        ))}
        {!found.length && <AutocompleteEmpty>No other mod has this name</AutocompleteEmpty>}
      </Autocomplete>
      <div className="flex flex-wrap gap-3 px-1">
        {mods.map((name) => (
          <Button
            key={name}
            look="glass"
            aria-label={`Remove ${name}`}
            onClick={() => setMods(mods.filter((mod) => mod !== name))}
          >
            {name}
            <Cross className="size-4" />
          </Button>
        ))}
      </div>
    </div>
  );
}
