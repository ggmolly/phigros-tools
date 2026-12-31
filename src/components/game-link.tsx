import { type ComponentProps, lazy, Suspense, useState } from "react";
import { createPortal } from "react-dom";

const GameDialog = lazy(() => import("./game-dialog"));

/** a phigrospp:// link: a phone follows it, a computer shows `page` (this one unless said) to scan */
export function GameLink({
  href,
  page,
  ...props
}: { href: string; page?: string } & ComponentProps<"a">) {
  const [asked, setAsked] = useState(false);
  return (
    <>
      <a
        {...props}
        href={href}
        onClick={(event) => {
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
