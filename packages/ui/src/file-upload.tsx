"use client";

import {
  type ComponentProps,
  type DragEvent,
  type MouseEvent,
  useEffect,
  useId,
  useImperativeHandle,
  useRef,
  useState,
} from "react";
import { CrossButton } from "./button.js";
import { cx } from "./cx.js";
import { useField } from "./field.js";

/** A file that wasn't taken: `accept` doesn't have its type, or there's only room for one. */
export type RejectedFile = { file: File; why: "type" | "count" };

type Picker = Omit<ComponentProps<"input">, "type" | "onChange"> & {
  /** What it holds. Without it, it keeps the last files picked. */
  files?: File[];
  onFiles?: (files: File[]) => void;
  onReject?: (rejected: RejectedFile[]) => void;
};

function isAccepted({ name, type }: File, accept: string) {
  if (!accept) return true;
  return accept
    .toLowerCase()
    .split(",")
    .map((kind) => kind.trim())
    .some((kind) => {
      if (kind.startsWith(".")) return name.toLowerCase().endsWith(kind);
      return kind.endsWith("/*") ? type.startsWith(kind.slice(0, -1)) : type === kind;
    });
}

function hold(input: HTMLInputElement, files: File[]) {
  const data = new DataTransfer();
  for (const file of files) data.items.add(file);
  input.files = data.files;
}

function FilePicker({
  files,
  onFiles,
  onReject,
  ref,
  style,
  className,
  children,
  ...props
}: Picker) {
  const input = useRef<HTMLInputElement>(null);
  const before = useRef<File[]>(undefined);
  const [over, setOver] = useState(false);
  const text = useId();
  const field = useField(props);
  useImperativeHandle(ref, () => input.current!);

  const remember = () => {
    before.current ??= [...(input.current!.files ?? [])];
  };
  const settle = (taken: File[] = []) => {
    hold(input.current!, files ?? (taken.length ? taken : (before.current ?? [])));
    before.current = undefined;
  };

  useEffect(() => {
    if (!files) return;
    const { form } = input.current!;
    let timer = 0;
    const fill = () => hold(input.current!, files);
    // a form says it's reset before it empties what it has
    const refill = () => {
      timer = window.setTimeout(fill);
    };
    fill();
    form?.addEventListener("reset", refill);
    return () => {
      form?.removeEventListener("reset", refill);
      clearTimeout(timer);
    };
  }, [files]);
  useEffect(() => {
    const picker = input.current!;
    const cancel = () => settle();
    picker.addEventListener("cancel", cancel);
    return () => picker.removeEventListener("cancel", cancel);
  });

  const take = () => {
    const { accept, multiple, files: list } = input.current!;
    const picked = [...(list ?? [])];
    const accepted = picked.filter((file) => isAccepted(file, accept));
    const taken = multiple ? accepted : accepted.slice(0, 1);
    const rejected = picked
      .filter((file) => !taken.includes(file))
      .map((file) => ({ file, why: accepted.includes(file) ? "count" : "type" }) as const);
    settle(taken);
    if (taken.length) onFiles?.(taken);
    if (rejected.length) onReject?.(rejected);
  };
  // browsers say nothing when the file it has is picked again, so it's empty while one picks
  const empty = (event: MouseEvent) => {
    if (event.target !== input.current) return;
    remember();
    input.current!.value = "";
  };
  const dragOver = (event: DragEvent) => {
    if (!event.dataTransfer.types.includes("Files")) return;
    event.preventDefault();
    const enabled = !input.current!.matches(":disabled");
    event.dataTransfer.dropEffect = enabled ? "copy" : "none";
    setOver(enabled);
  };
  const dragLeave = ({ currentTarget, relatedTarget }: DragEvent) => {
    if (!(relatedTarget instanceof Node && currentTarget.contains(relatedTarget))) setOver(false);
  };
  const drop = (event: DragEvent) => {
    if (!event.dataTransfer.files.length) return;
    event.preventDefault();
    setOver(false);
    remember();
    // a folder is among the files too, but can't be read as one
    const items = [...event.dataTransfer.items].filter((item) => item.webkitGetAsEntry()?.isFile);
    hold(
      input.current!,
      items.flatMap((item) => item.getAsFile() ?? []),
    );
    input.current!.dispatchEvent(new Event("change", { bubbles: true }));
  };

  return (
    // biome-ignore lint/a11y/useKeyWithClickEvents: the browser clicks the input for the keys too
    <label
      data-over={over || undefined}
      style={style}
      onClick={empty}
      onDragOver={dragOver}
      onDragLeave={dragLeave}
      onDrop={drop}
      className={cx(
        "plate base:cursor-pointer base:place-items-center base:text-center has-disabled:cursor-default has-disabled:opacity-40",
        className,
      )}
    >
      <input
        {...field}
        {...(field.id && { "aria-labelledby": `${field["aria-labelledby"]} ${text}` })}
        {...props}
        ref={input}
        type="file"
        onChange={take}
        className="sr-only"
      />
      <span id={text} className="contents">
        {children}
      </span>
    </label>
  );
}

/** An area to drop files on, or to click to pick them. They're sent with the form it's in, under its `name`. */
export function FileUpload({ className, ...props }: Picker) {
  return (
    <FilePicker
      {...props}
      className={cx(
        "base:plate-fill grid base:min-h-36 base:content-center base:gap-2 base:px-12 base:py-5 base:text-lg base:[&_svg]:size-9",
        "before:border-2 before:border-dashed base:before:border-white/50 has-aria-invalid:before:border-red not-has-disabled:hover:before:border-white",
        "data-over:before:border-white data-over:before:border-solid data-over:before:bg-white/20 data-over:before:shadow-glow",
        className,
      )}
    />
  );
}

/** The same as a button, which files can be dropped on too. */
export function FileUploadButton({ className, ...props }: Picker) {
  return (
    <FilePicker
      {...props}
      className={cx(
        "base:plate-white inline-flex base:min-h-10 base:justify-center base:gap-2 base:px-6 base:py-1 base:text-ink",
        "not-has-disabled:hover:before:shadow-glow data-over:before:bg-glow data-over:before:shadow-glow",
        className,
      )}
    />
  );
}

/** The name of a file in a row of a List, whole even when it's long. */
export function FileName({ className, children, ...props }: ComponentProps<"span">) {
  return (
    <span
      {...props}
      className={cx(
        "base:min-w-0 base:flex-1 base:py-1 base:leading-tight wrap-anywhere",
        className,
      )}
    >
      <bdi>{children}</bdi>
    </span>
  );
}

const UNITS = ["byte", "kilobyte", "megabyte", "gigabyte"];

/** How big a file is, such as 1.4 MB. */
export function FileSize({
  bytes,
  locale,
  className,
  ...props
}: Omit<ComponentProps<"data">, "value" | "children"> & { bytes: number; locale: string }) {
  const power = Math.min(Math.floor(Math.log10(bytes || 1) / 3), UNITS.length - 1);
  const size = new Intl.NumberFormat(locale, {
    style: "unit",
    unit: UNITS[power],
    unitDisplay: power ? "short" : "long",
    maximumFractionDigits: 1,
  });
  return (
    <data
      dir="auto"
      {...props}
      value={bytes}
      className={cx("base:whitespace-nowrap base:text-dim base:tabular-nums", className)}
    >
      {size.format(bytes / 1000 ** power)}
    </data>
  );
}

/** The cross that takes a file out of the list, at the end of its row. */
export function FileRemove({ className, ...props }: ComponentProps<typeof CrossButton>) {
  return <CrossButton {...props} className={cx("base:-me-3 base:size-10", className)} />;
}
