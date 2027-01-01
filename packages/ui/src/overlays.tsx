"use client";

import type { ComponentProps } from "react";
import { cx } from "./cx.js";

/** Words over a play that leave its middle free: the first ones at its start, the last ones at its end. */
export function Hud({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      {...props}
      className={cx(
        "pointer-events-none flex base:justify-between base:gap-8 base:px-5",
        className,
      )}
    />
  );
}

/** Sparks flying out of the middle of its box, once. A new key throws them again. */
export function Sparks({
  count = 12,
  reach = 150,
  className,
  ...props
}: Omit<ComponentProps<"span">, "children"> & { count?: number; reach?: number }) {
  return (
    <span
      aria-hidden="true"
      {...props}
      className={cx(
        "pointer-events-none base:absolute base:inset-0 base:text-perfect motion-reduce:hidden",
        className,
      )}
    >
      {Array.from({ length: count }, (_, index) => {
        const angle = (index / count) * 2 * Math.PI;
        // some go less far, the same at each render
        const far = reach * (0.5 + 0.5 * ((index * 0.618) % 1));
        return (
          <span
            // biome-ignore lint/suspicious/noArrayIndexKey: a spark is its place
            key={index}
            className="absolute top-1/2 left-1/2 -m-2 size-4 animate-spark bg-current"
            style={{
              "--x": `${Math.cos(angle) * far}px`,
              "--y": `${Math.sin(angle) * far}px`,
            }}
          />
        );
      })}
    </span>
  );
}
