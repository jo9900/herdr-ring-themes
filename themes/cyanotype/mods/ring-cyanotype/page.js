// The whole window as one sheet. A block clips what its mod draws, yet a drawing has marks that run
// across blocks: outlines around a figure, the revision cloud, the arrow, the dimension line, the rulers.
// So every mark is placed in sheet coordinates (layout px from the window's top-left), and each block
// draws the marks that touch it, shifted to its own origin. Together the pieces make one picture.

import { layout, shared, setShared } from "herdr";

const SIZE_KEY = "cyanotype.sheet";

export const inset = (box, top, right, bottom, left) =>
  ({ x: box.x + left, y: box.y + top, w: box.w - left - right, h: box.h - top - bottom });

export const grow = (box, by) => inset(box, -by, -by, -by, -by);

export const touches = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

const bounded = (node, size) => Math.min(node.max ?? Infinity, Math.max(node.min ?? 0, size));

// Places a layout node and everything below it. This sheet's nodes use sizes and borders, but no gaps.
function place(node, box, boxes) {
  boxes[node.id] = box;
  const children = (node.children ?? []).filter(child => !child.hidden);
  if (!children.length) return;
  const border = node.border?.width ?? 0;
  const inner = grow(box, -border);
  const along = node.type === "row" ? inner.w : inner.h;
  const fixed = (child) => child.size?.px ?? null;
  const taken = children.reduce((sum, child) => sum + (fixed(child) === null ? 0 : bounded(child, fixed(child))), 0);
  const weights = children.reduce((sum, child) => sum + (fixed(child) === null ? child.size?.weight ?? 1 : 0), 0);
  let at = 0;
  for (const child of children) {
    const size = fixed(child) === null ? (along - taken) * (child.size?.weight ?? 1) / weights : bounded(child, fixed(child));
    place(child, node.type === "row"
      ? { x: inner.x + at, y: inner.y, w: size, h: inner.h }
      : { x: inner.x, y: inner.y + at, w: inner.w, h: size }, boxes);
    at += size;
  }
}

// The box of every layout node by id, or null until the window's size is known.
export function sheetBoxes() {
  const size = shared(SIZE_KEY);
  const root = layout();
  if (!size?.w || !size?.h || !root) return null;
  const boxes = {};
  place(root, { x: 0, y: 0, w: size.w, h: size.h }, boxes);
  return boxes;
}

// A mod cannot ask for the window's size, so the bottom ruler reports its width and the left ruler its
// height, plus what lies above and below it.
export function reportSize(part) {
  const size = shared(SIZE_KEY) ?? {};
  const next = { w: size.w ?? 0, h: size.h ?? 0, ...part };
  if (Math.abs(next.w - (size.w ?? 0)) >= 0.5 || Math.abs(next.h - (size.h ?? 0)) >= 0.5) setShared(SIZE_KEY, next);
}

// Height of the rows above and below the left ruler.
export function heightBesideRuler() {
  return (layout()?.children ?? []).reduce((sum, child) => sum + (child.size?.px ?? 0), 0);
}
