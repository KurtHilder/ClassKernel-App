// Switching between the classroom pages and the open tools, like switching
// between apps: each tool stays open in the background, just as it was left,
// until the teacher closes it, and Ctrl+Tab goes back to whatever was in front
// before. The store (appStore.ts) keeps the lists; this works them out.

/** The classroom pages, as one entry in the switching order (no tool has this id). */
export const CLASSROOM = "classroom";

/**
 * The most tools kept open at once. Opening one more closes the one used
 * longest ago, so a day of lessons doesn't leave every tool running.
 */
export const MAX_OPEN_TOOLS = 8;

/** The order with `key` moved to the front (most recent first). */
export function touch(order: readonly string[], key: string): string[] {
  return [key, ...order.filter((k) => k !== key)];
}

export interface Opened {
  /** The open tools, in the order they were opened (the switcher's order). */
  open: string[];
  /** Most recently used first: tool ids and CLASSROOM. */
  order: string[];
  /** The tool closed to make room, if one was. */
  closed: string | null;
}

/**
 * Bring a tool to the front, opening it if it isn't open. A new one goes at
 * the end of the switcher; past `max`, the open tool used longest ago closes.
 */
export function openTool(open: readonly string[], order: readonly string[], id: string, max = MAX_OPEN_TOOLS): Opened {
  let nextOpen = open.includes(id) ? [...open] : [...open, id];
  let nextOrder = touch(order, id);
  let closed: string | null = null;
  if (nextOpen.length > max) {
    // Least recently used: furthest back in the order, or never in it at all.
    const rank = (t: string) => {
      const i = nextOrder.indexOf(t);
      return i < 0 ? Infinity : i;
    };
    closed = nextOpen.filter((t) => t !== id).reduce((a, b) => (rank(b) > rank(a) ? b : a));
    nextOpen = nextOpen.filter((t) => t !== closed);
    nextOrder = nextOrder.filter((t) => t !== closed);
  }
  return { open: nextOpen, order: nextOrder, closed };
}

export interface Closed {
  open: string[];
  order: string[];
  /** Where to go if the closed tool was in front: the last thing used before it. */
  next: string;
}

/** Close a tool: it goes from the switcher, and from the order. */
export function closeTool(open: readonly string[], order: readonly string[], id: string): Closed {
  const nextOrder = order.filter((k) => k !== id);
  return {
    open: open.filter((t) => t !== id),
    order: nextOrder,
    next: nextOrder.find((k) => k === CLASSROOM || open.includes(k)) ?? CLASSROOM,
  };
}

/**
 * Where Ctrl+Tab goes from `current`: the last thing used before it, if that
 * is still open (the classroom always is). Null when there is nowhere else.
 */
export function previous(order: readonly string[], current: string, open: readonly string[]): string | null {
  return order.find((k) => k !== current && (k === CLASSROOM || open.includes(k))) ?? (current !== CLASSROOM ? CLASSROOM : null);
}

/**
 * Only the tools still switched on stay open: a tool switched off in Settings
 * (or in the settings of a data folder opened later) closes with it, so it
 * holds no place among the eight and Ctrl+Tab never goes to it. The same
 * lists come back when nothing closes.
 */
export function keepSwitchedOn(open: string[], order: string[], on: readonly string[]): { open: string[]; order: string[] } {
  if (open.every((t) => on.includes(t))) return { open, order };
  return { open: open.filter((t) => on.includes(t)), order: order.filter((k) => k === CLASSROOM || on.includes(k)) };
}
