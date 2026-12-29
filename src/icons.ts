export const icons = [
  "auto",
  "flower",
  "scissors",
  "stars",
  "brush",
  "palette",
  "heart",
  "eye",
  "gem",
  "waves",
  "sun",
  "leaf",
] as const;
export type IconKey = (typeof icons)[number];
