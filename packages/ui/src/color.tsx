"use client";

import { type ComponentProps, createContext, type PointerEvent, useContext, useState } from "react";
import { Choice, ChoiceGroup } from "./choice.js";
import { cx } from "./cx.js";
import { ScaleProvider, Thumb } from "./slider.js";
import type { Labelled } from "./types.js";

/** "#rrggbb", or "#rrggbbaa" for one that's see-through. */
export type Color = `#${string}`;

// h goes from 0 to 360, the others from 0 to 1
type Hsva = { h: number; s: number; v: number; a: number };

function toHsva(color: Color): Hsva {
  const [r = 0, g = 0, b = 0, a = 1] = (color.slice(1).match(/../g) ?? []).map(
    (part) => Number.parseInt(part, 16) / 255,
  );
  const v = Math.max(r, g, b);
  const chroma = v - Math.min(r, g, b);
  const sector = v === r ? (g - b) / chroma : v === g ? (b - r) / chroma + 2 : (r - g) / chroma + 4;
  return { h: chroma ? (sector * 60 + 360) % 360 : 0, s: v ? chroma / v : 0, v, a };
}

function toColor({ h, s, v, a }: Hsva): Color {
  const channel = (offset: number) => {
    const k = (offset + h / 60) % 6;
    return v - v * s * Math.max(0, Math.min(k, 4 - k, 1));
  };
  const parts = [channel(5), channel(3), channel(1), ...(a < 1 ? [a] : [])];
  return `#${parts
    .map((part) =>
      Math.round(part * 255)
        .toString(16)
        .padStart(2, "0"),
    )
    .join("")}`;
}

/** Shows a color, over a checker when it's see-through. */
export function Swatch({ color, className, ...props }: ComponentProps<"span"> & { color: Color }) {
  return (
    <span
      {...props}
      className={cx(
        "slanted inline-block base:h-7 base:w-20 shrink-0 border base:border-white/50 base:bg-checker bg-clip-padding base:bg-size-[0.75rem_0.75rem] forced-color-adjust-none",
        className,
      )}
    >
      <span className="block size-full" style={{ backgroundColor: color }} />
    </span>
  );
}

const PickerContext = createContext<[Hsva, (part: Partial<Hsva>) => void]>([
  { h: 0, s: 0, v: 0, a: 1 },
  () => undefined,
]);

/** What its parts change together: a ColorArea, a ColorHue, a ColorAlpha, a ColorSwatches, a ColorCode. */
export function ColorPicker({
  value,
  onValueChange,
  className,
  ...props
}: ComponentProps<"div"> & { value: Color; onValueChange: (value: Color) => void }) {
  // a gray has no hue and black no saturation: what was picked is kept until another color comes from outside
  const [picked, setPicked] = useState(() => toHsva(value));
  const hsva = toColor(picked) === toColor(toHsva(value)) ? picked : toHsva(value);
  const change = (part: Partial<Hsva>) => {
    const next = { ...hsva, ...part };
    setPicked(next);
    onValueChange(toColor(next));
  };
  return (
    <PickerContext value={[hsva, change]}>
      <div {...props} className={cx("grid base:gap-3", className)} />
    </PickerContext>
  );
}

/** From white to the hue across, to black down. Two hidden ranges move in it with the arrow keys. */
export function ColorArea({
  saturationLabel,
  brightnessLabel,
  className,
  ...props
}: Omit<ComponentProps<"div">, "children"> & {
  saturationLabel: string;
  brightnessLabel: string;
}) {
  const [{ h, s, v, a }, change] = useContext(PickerContext);
  const clamp = (share: number) => Math.max(0, Math.min(1, share));
  const pick = (event: PointerEvent<HTMLDivElement>) => {
    if (!event.buttons) return;
    const { clientWidth, clientHeight } = event.currentTarget;
    // from its own corner, whatever its slant
    const { offsetX, offsetY } = event.nativeEvent;
    change({ s: clamp(offsetX / clientWidth), v: 1 - clamp(offsetY / clientHeight) });
  };
  const ranges = [
    [saturationLabel, s, (share: number) => change({ s: share })],
    [brightnessLabel, v, (share: number) => change({ v: share })],
  ] as const;
  return (
    <div
      {...props}
      className={cx(
        "slanted relative base:h-44 base:cursor-crosshair touch-none base:border-white base:border-x base:bg-linear-to-r from-white to-(--hue) forced-color-adjust-none has-focus-visible:outline-2 has-focus-visible:outline-glow has-focus-visible:outline-offset-2",
        className,
      )}
      style={{ "--hue": toColor({ h, s: 1, v: 1, a: 1 }) }}
      onPointerDown={(event) => {
        event.currentTarget.setPointerCapture(event.pointerId);
        pick(event);
      }}
      onPointerMove={pick}
    >
      <div className="pointer-events-none absolute inset-0 bg-linear-to-t from-black to-clear" />
      {ranges.map(([label, share, onShare]) => (
        <input
          key={label}
          type="range"
          aria-label={label}
          max={100}
          value={Math.round(share * 100)}
          onChange={(event) => onShare(event.currentTarget.valueAsNumber / 100)}
          className="sr-only"
        />
      ))}
      <span
        className="pointer-events-none absolute -m-2 size-4 border-2 border-white outline outline-black"
        style={{
          left: `${s * 100}%`,
          top: `${(1 - v) * 100}%`,
          backgroundColor: toColor({ h, s, v, a }),
        }}
      />
    </div>
  );
}

function Strip({ max, className, ...props }: ComponentProps<typeof Thumb> & { max: number }) {
  return (
    <div
      className={cx(
        "slanted relative base:h-6 base:border-white base:border-x forced-color-adjust-none [--thumb:0.75rem]",
        className,
      )}
    >
      <ScaleProvider value={{ min: 0, max, step: max / 360 }}>
        <Thumb {...props} className="-inset-y-0.5 border-2 border-white outline outline-black" />
      </ScaleProvider>
    </div>
  );
}

export function ColorHue(props: { className?: string } & Labelled) {
  const [{ h }, change] = useContext(PickerContext);
  return (
    <Strip
      {...props}
      max={360}
      value={h}
      onValueChange={(next) => change({ h: next % 360 })}
      className={cx(
        "base:bg-[linear-gradient(to_right,red,yellow,lime,cyan,blue,magenta,red)]",
        props.className,
      )}
    />
  );
}

export function ColorAlpha(props: { className?: string } & Labelled) {
  const [{ h, s, v, a }, change] = useContext(PickerContext);
  return (
    <div className="grid *:col-start-1 *:row-start-1">
      <span className="slanted bg-checker bg-size-[0.75rem_0.75rem]" />
      <div style={{ "--solid": toColor({ h, s, v, a: 1 }) }}>
        <Strip
          {...props}
          max={1}
          value={a}
          onValueChange={(next) => change({ a: next })}
          className={cx("base:bg-linear-to-r from-clear to-(--solid)", props.className)}
        />
      </div>
    </div>
  );
}

/** The color picked, written and to write: it changes once what's typed is a color. */
export function ColorCode({
  className,
  ...props
}: Omit<ComponentProps<"input">, "value" | "onChange"> & Labelled) {
  const [hsva, change] = useContext(PickerContext);
  const [typed, setTyped] = useState<string>();
  return (
    <input
      spellCheck={false}
      {...props}
      value={typed ?? toColor(hsva).toUpperCase()}
      onChange={(event) => {
        const text = event.currentTarget.value;
        const hex = /^#?([\da-f]{6}(?:[\da-f]{2})?)$/i.exec(text)?.[1];
        setTyped(text);
        if (hex) change(toHsva(`#${hex}`));
      }}
      onBlur={() => setTyped(undefined)}
      className={cx(
        "base:min-h-7 base:w-full base:min-w-0 base:bg-clear base:text-center uppercase hover:text-glow focus-visible:outline-2 focus-visible:outline-glow",
        className,
      )}
    />
  );
}

/** Colors ready to pick, each with its name. */
export function ColorSwatches({
  colors,
  className,
  ...props
}: Omit<ComponentProps<"fieldset">, "children"> & {
  colors: readonly { color: Color; name: string }[];
}) {
  const [hsva, change] = useContext(PickerContext);
  return (
    <ChoiceGroup {...props} className={cx("flex flex-wrap", className)}>
      {colors.map(({ color, name }) => (
        <Choice
          key={color}
          aria-label={name}
          title={name}
          checked={toColor(hsva) === color.toLowerCase()}
          onChange={() => change(toHsva(color))}
          className="p-1 plate-clear"
        >
          <Swatch color={color} className="h-5 w-6" />
        </Choice>
      ))}
    </ChoiceGroup>
  );
}
