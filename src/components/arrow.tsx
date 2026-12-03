import { createLink } from "@tanstack/react-router";

// drawn by its CSS (.button-arrow in styles/shapes.css): a page lists hundreds of them
export function Arrow() {
  return <span className="button-arrow" aria-hidden="true" />;
}

/** The ghost button leading back to the page a page was opened from. */
export const BackLink = createLink(({ children, ...props }: React.ComponentProps<"a">) => (
  <a {...props} className="btn btn-ghost">
    <span className="chart-player-back">
      <Arrow />
    </span>
    {children}
  </a>
));
