import { createLink } from "@tanstack/react-router";

// drawn in CSS (.button-arrow in styles/shapes.css) since a page can list hundreds
export function Arrow() {
  return <span className="button-arrow" aria-hidden="true" />;
}

export const BackLink = createLink(({ children, ...props }: React.ComponentProps<"a">) => (
  <a {...props} className="btn btn-ghost">
    <span className="chart-player-back">
      <Arrow />
    </span>
    {children}
  </a>
));
