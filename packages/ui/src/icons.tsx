import type { ComponentProps } from "react";
import { cx } from "./cx.js";

/** An icon of 24 by 24 drawn with lines, in the color of the text. It says nothing to a screen reader. */
export function Icon({ className, ...props }: ComponentProps<"svg">) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...props}
      className={cx("base:size-6 shrink-0", className)}
    />
  );
}

// from Lucide (ISC license, lucide.dev), as the game's
const lucide = (path: string) => (props: Omit<ComponentProps<"svg">, "children">) => (
  <Icon {...props}>
    <path d={path} />
  </Icon>
);

export const ArrowLeft = lucide("m12 19-7-7 7-7M19 12H5");
export const ArrowRight = lucide("m12 5 7 7-7 7M5 12h14");
export const ArrowDown = lucide("M12 5v14m7-7-7 7-7-7");
export const ChevronLeft = lucide("m15 18-6-6 6-6");
export const ChevronRight = lucide("m9 18 6-6-6-6");
export const ChevronDown = lucide("m6 9 6 6 6-6");
export const ChevronUp = lucide("m18 15-6-6-6 6");
export const Check = lucide("M20 6 9 17l-5-5");
export const Cross = lucide("M18 6 6 18M6 6l12 12");
export const Minus = lucide("M5 12h14");
export const Plus = lucide("M5 12h14M12 5v14");
export const Search = lucide("m21 21-4.34-4.34M3 11a8 8 0 1 0 16 0 8 8 0 1 0-16 0");
export const Star = lucide(
  "M11.525 2.295a.53.53 0 0 1 .95 0l2.31 4.679a2.123 2.123 0 0 0 1.595 1.16l5.166.756a.53.53 0 0 1 .294.904l-3.736 3.638a2.123 2.123 0 0 0-.611 1.878l.882 5.14a.53.53 0 0 1-.771.56l-4.618-2.428a2.122 2.122 0 0 0-1.973 0L6.396 21.01a.53.53 0 0 1-.77-.56l.881-5.139a2.122 2.122 0 0 0-.611-1.879L2.16 9.795a.53.53 0 0 1 .294-.906l5.165-.755a2.122 2.122 0 0 0 1.597-1.16z",
);
export const Trophy = lucide(
  "M10 14.66V17a1 1 0 0 1-1 1 2 2 0 0 0-2 2v2M14 14.66V17a1 1 0 0 0 1 1 2 2 0 0 1 2 2v2M17.916 10H19.5A2.5 2.5 0 0 0 22 7.5V5a1 1 0 0 0-1-1h-3M4 22h16M6 9a6 6 0 0 0 12 0V3a1 1 0 0 0-1-1H7a1 1 0 0 0-1 1zM6.084 10H4.5A2.5 2.5 0 0 1 2 7.5V5a1 1 0 0 1 1-1h3",
);
export const Eye = lucide(
  "M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0M9 12a3 3 0 1 0 6 0 3 3 0 1 0-6 0",
);
export const Users = lucide(
  "M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M5 7a4 4 0 1 0 8 0 4 4 0 1 0-8 0M22 21v-2a4 4 0 0 0-3-3.87M16 3.128a4 4 0 0 1 0 7.744",
);
export const Play = lucide(
  "M5 5a2 2 0 0 1 3.008-1.728l11.997 6.998a2 2 0 0 1 .003 3.458l-12 7A2 2 0 0 1 5 19z",
);
export const Upload = lucide("M12 3v12m5-7-5-5-5 5M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4");
export const Ellipsis = lucide(
  "M11 12a1 1 0 1 0 2 0 1 1 0 1 0-2 0M18 12a1 1 0 1 0 2 0 1 1 0 1 0-2 0M4 12a1 1 0 1 0 2 0 1 1 0 1 0-2 0",
);

// the game's own, drawn again
export const Retry = lucide("M12 1.5A10.5 10.5 0 1 1 5.2 4M1.2 4.9l4.2-.7.3 4.4");
export const Sliders = lucide(
  "M1 4.5h8.5m6 0H23M1 12h4m6 0h12M1 19.5h14.5m6 0H23M9.5 4.5a3 3 0 1 0 6 0 3 3 0 1 0-6 0M5 12a3 3 0 1 0 6 0 3 3 0 1 0-6 0M15.5 19.5a3 3 0 1 0 6 0 3 3 0 1 0-6 0",
);

export function PlaySolid(props: Omit<ComponentProps<"svg">, "children">) {
  return (
    <Icon fill="currentColor" stroke="none" {...props}>
      <path d="M4 1.5v21L22.5 12z" />
    </Icon>
  );
}
