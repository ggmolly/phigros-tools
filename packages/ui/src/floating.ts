"use client";

import { type CSSProperties, useId } from "react";

/** Ties what floats to what it's beside. The one is given the style `anchored` makes of its own, the other the style
 * `floating`, the class `floating` and the popover's `id`. */
export function useFloating() {
  const id = useId();
  const name = `--${id}`;
  return {
    id,
    // a button may have a menu and a tooltip, so it keeps the names it has
    anchored: (style?: CSSProperties): CSSProperties => ({
      ...style,
      anchorName: [style?.anchorName, name].filter(Boolean).join(", "),
    }),
    floating: { positionAnchor: name },
  };
}
