import { type DragEvent, useState } from "react";

/** the props of an element files are dropped on, `data-over` while something is dragged over it */
export function useDrop(take: (file?: File) => void) {
  const [over, setOver] = useState(false);
  return {
    "data-over": over || undefined,
    onDragOver(event: DragEvent) {
      event.preventDefault();
      setOver(true);
    },
    onDragLeave(event: DragEvent) {
      if (!event.currentTarget.contains(event.relatedTarget as Node)) setOver(false);
    },
    onDrop(event: DragEvent) {
      setOver(false);
      // a FileUpload inside has taken it
      if (event.defaultPrevented) return;
      event.preventDefault();
      take(event.dataTransfer.files[0]);
    },
  };
}
