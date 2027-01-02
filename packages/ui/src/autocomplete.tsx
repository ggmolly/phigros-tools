"use client";

import {
  Children,
  type ComponentProps,
  createContext,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";
import { cx } from "./cx.js";
import { Input, useField } from "./field.js";
import { useFloating } from "./floating.js";

type Suggestions = {
  active?: string;
  setActive: (option: string) => void;
  pick: (value: string) => void;
  say: (text: string) => void;
};

const SuggestionsContext = createContext<Suggestions | undefined>(undefined);

function useSuggestions() {
  const suggestions = useContext(SuggestionsContext);
  if (!suggestions) throw new Error("This has to be in an Autocomplete");
  return suggestions;
}

/** An Input that suggests as one types. Its children are the suggestions for its value, which the caller finds: picking one
 * puts its value in the input, then calls `onPick`. */
export function Autocomplete({
  value,
  onValueChange,
  onPick,
  onKeyDown,
  onClick,
  onBlur,
  style,
  children,
  ...props
}: Omit<ComponentProps<"input">, "value" | "defaultValue" | "onChange"> & {
  value: string;
  onValueChange: (value: string) => void;
  onPick?: (value: string) => void;
}) {
  const field = useField(props);
  const { id, anchored, floating } = useFloating();
  const list = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState<string>();
  const [said, say] = useState("");
  const shown = open && Children.toArray(children).length > 0;
  useEffect(() => {
    list.current?.togglePopover?.(shown);
  }, [shown]);

  const close = () => {
    setOpen(false);
    setActive(undefined);
  };
  const pick = (picked: string) => {
    close();
    onValueChange(picked);
    onPick?.(picked);
  };
  const move = (by: 1 | -1) => {
    const options = [...(list.current?.querySelectorAll("[role=option]") ?? [])];
    const at = options.findIndex((option) => option.id === active);
    const next = options.at(Math.max(at + by, -1) % options.length);
    setActive(next?.id);
    next?.scrollIntoView({ block: "nearest" });
  };

  return (
    <SuggestionsContext value={{ active, setActive, pick, say }}>
      <Input
        autoComplete="off"
        {...props}
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={shown}
        aria-controls={id}
        aria-activedescendant={shown ? active : undefined}
        style={anchored(style)}
        value={value}
        onChange={(event) => {
          onValueChange(event.currentTarget.value);
          setOpen(true);
          setActive(undefined);
          list.current?.scrollTo(0, 0);
        }}
        onClick={(event) => {
          onClick?.(event);
          setOpen(true);
        }}
        onBlur={(event) => {
          onBlur?.(event);
          close();
        }}
        onKeyDown={(event) => {
          onKeyDown?.(event);
          // keys typed into an input method are its own, Safari says so of its last Enter with 229 only
          if (event.nativeEvent.isComposing || event.keyCode === 229) return;
          if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            event.preventDefault();
            if (shown) move(event.key === "ArrowDown" ? 1 : -1);
            else setOpen(true);
          } else if (event.key === "Enter") {
            const option = shown && active && document.getElementById(active);
            if (option) {
              event.preventDefault();
              option.click();
            } else close();
          } else if (event.key === "Escape" && (shown || value)) {
            event.preventDefault();
            if (!shown) onValueChange("");
            close();
          }
        }}
      />
      <div
        ref={list}
        id={id}
        popover="manual"
        role="listbox"
        aria-label={props["aria-label"]}
        aria-labelledby={props["aria-labelledby"] ?? field["aria-labelledby"]}
        tabIndex={-1}
        style={floating}
        onMouseDown={(event) => event.preventDefault()}
        onPointerLeave={() => setActive(undefined)}
        className="floating max-h-72 min-w-[anchor-size(width)] scroll-py-1 bg-panel py-1 text-white forced-colors:border"
      >
        {children}
      </div>
      <span role="status" className="sr-only">
        {shown && said}
      </span>
    </SuggestionsContext>
  );
}

/** One of the suggestions: a cover, a name, an AutocompleteNote. */
export function AutocompleteOption({
  value,
  className,
  onClick,
  onPointerMove,
  ...props
}: Omit<ComponentProps<"div">, "id"> & { value: string }) {
  const { active, setActive, pick } = useSuggestions();
  const id = useId();
  return (
    // biome-ignore lint/a11y/useFocusableInteractive lint/a11y/useKeyWithClickEvents: the input keeps the focus and has the keys
    <div
      {...props}
      id={id}
      role="option"
      aria-selected={id === active}
      onPointerMove={(event) => {
        onPointerMove?.(event);
        setActive(id);
      }}
      onClick={(event) => {
        onClick?.(event);
        pick(value);
      }}
      className={cx(
        "flex base:cursor-pointer base:items-center base:gap-3 base:px-5 base:py-1.5 aria-selected:bg-white aria-selected:text-ink forced-colors:aria-selected:outline-2 forced-colors:aria-selected:-outline-offset-2",
        className,
      )}
    />
  );
}

/** What tells a suggestion from the others, at its end. */
export function AutocompleteNote({ className, ...props }: ComponentProps<"small">) {
  return (
    <small
      {...props}
      className={cx("base:ms-auto base:text-end base:text-sm base:opacity-70", className)}
    />
  );
}

/** What the list says when it has nothing to pick, or is still searching. A screen reader says it too. */
export function AutocompleteEmpty({ className, ...props }: Omit<ComponentProps<"p">, "ref">) {
  const { say } = useSuggestions();
  const text = useRef<HTMLParagraphElement>(null);
  // said from a role="status" that is always there: one that comes with its text often isn't read
  useEffect(() => say(text.current?.textContent ?? ""));
  useEffect(() => () => say(""), [say]);
  return (
    <p
      {...props}
      ref={text}
      aria-hidden="true"
      className={cx("base:px-5 base:py-1.5 base:text-dim", className)}
    />
  );
}
