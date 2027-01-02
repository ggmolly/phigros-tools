import {
  type ComponentProps,
  type ElementType,
  lazy,
  type MouseEvent,
  Suspense,
  useState,
} from "react";
import { createPortal } from "react-dom";

const GameDialog = lazy(() => import("./game-dialog"));

/** a phigrospp:// link, which can look `as` a ButtonLink: a phone follows it, a computer shows `page` (this one unless
 * said) to scan */
export function GameLink({
  href,
  page,
  as: Anchor = "a",
  ...props
}: { href: string; page?: string; as?: ElementType<ComponentProps<"a">> } & ComponentProps<"a">) {
  const [asked, setAsked] = useState(false);
  return (
    <>
      <Anchor
        {...props}
        href={href}
        onClick={(event: MouseEvent<HTMLAnchorElement>) => {
          if (!matchMedia("(hover: hover) and (pointer: fine)").matches) return;
          event.preventDefault();
          setAsked(true);
        }}
      />
      {/* out of the paragraph the link may be in, which can't hold a dialog */}
      {asked &&
        createPortal(
          <Suspense>
            <GameDialog href={href} page={page} onClose={() => setAsked(false)} />
          </Suspense>,
          document.body,
        )}
    </>
  );
}
