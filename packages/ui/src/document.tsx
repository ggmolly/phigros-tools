import type { ComponentProps } from "react";
import { cx } from "./cx.js";

/** A paragraph. Titles are a HeaderTitle, tables a Table. */
export function DocumentText({ className, ...props }: ComponentProps<"p">) {
  return <p {...props} className={cx("base:text-pretty", className)} />;
}

export function DocumentLink({ className, ...props }: ComponentProps<"a">) {
  return (
    <a
      {...props}
      className={cx(
        "base:text-white underline underline-offset-2 hover:text-glow focus-visible:outline-2 focus-visible:outline-glow",
        className,
      )}
    />
  );
}

export function DocumentCode({ className, ...props }: ComponentProps<"code">) {
  return <code {...props} className={cx("base:font-sans base:text-perfect", className)} />;
}

/** A list, which can hold others. */
export function DocumentList({ className, ...props }: ComponentProps<"ul">) {
  return <ul {...props} className={cx("list-disc base:ps-6", className)} />;
}

export function DocumentQuote({ className, ...props }: ComponentProps<"blockquote">) {
  return (
    <blockquote
      {...props}
      className={cx(
        "flex base:gap-3 base:text-dim before:slanted before:w-0.5 before:shrink-0 before:bg-white",
        className,
      )}
    />
  );
}

/** Lines of code on a plate, which scroll when they're too long. */
export function DocumentPre({ className, children, ...props }: ComponentProps<"pre">) {
  return (
    <pre
      {...props}
      className={cx("plate base:plate-fill min-w-0 base:px-5 base:py-2.5", className)}
    >
      <code className="block overflow-x-auto font-sans text-perfect text-sm">{children}</code>
    </pre>
  );
}
