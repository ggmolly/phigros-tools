/** Joins class names, leaving out those that aren't there. */
export const cx = (...names: (string | false | undefined)[]) => names.filter(Boolean).join(" ");
