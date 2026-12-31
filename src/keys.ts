/** an event's keys as a shortcut names them: Ctrl+KeyK, whatever the layout's letters */
export const pressed = (event: KeyboardEvent) =>
  (event.ctrlKey || event.metaKey ? "Ctrl+" : "") +
  (event.shiftKey ? "Shift+" : "") +
  (event.altKey ? "Alt+" : "") +
  event.code;
