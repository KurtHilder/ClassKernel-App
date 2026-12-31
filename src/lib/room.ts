// Room canvas dimensions, shared by geometry code and the SVG views.

import type { Desk } from "./types";

export const ROOM_W = 900;
export const ROOM_H = 640;
export const GRID = 20;

export interface ViewBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * The box a desk takes up in the room as it is drawn, turned about its centre.
 * Its own x, y, w and h are those from before it was turned.
 */
export function seenBox(d: Pick<Desk, "x" | "y" | "w" | "h" | "rotation">): ViewBox {
  let { w, h } = d;
  if (d.rotation % 180 !== 0) {
    const isQuarter = d.rotation % 90 === 0;
    const rad = (d.rotation * Math.PI) / 180;
    const cos = isQuarter ? 0 : Math.abs(Math.cos(rad));
    const sin = isQuarter ? 1 : Math.abs(Math.sin(rad));
    [w, h] = [d.w * cos + d.h * sin, d.w * sin + d.h * cos];
  }
  return { x: d.x + (d.w - w) / 2, y: d.y + (d.h - h) / 2, w, h };
}

/** The box round several, or null for none. */
export function boxRound(boxes: readonly ViewBox[]): ViewBox | null {
  if (boxes.length === 0) return null;
  const x = Math.min(...boxes.map((b) => b.x));
  const y = Math.min(...boxes.map((b) => b.y));
  return { x, y, w: Math.max(...boxes.map((b) => b.x + b.w)) - x, h: Math.max(...boxes.map((b) => b.y + b.h)) - y };
}

/** Room units kept around the furniture, so the front-of-room marker still fits. */
const FIT_MARGIN = 30;

/**
 * The part of the room the furniture occupies, plus a margin: what the Seats
 * and Lesson views zoom to when no view crop has been set, so seats and names
 * come out as large as the screen allows. The whole room when there are no desks.
 */
export function fitView(desks: Desk[]): ViewBox {
  const whole = { x: 0, y: 0, w: ROOM_W, h: ROOM_H };
  const box = boxRound(desks.map(seenBox));
  if (!box) return whole;
  const x = Math.max(0, Math.floor(box.x - FIT_MARGIN));
  const y = Math.max(0, Math.floor(box.y - FIT_MARGIN));
  const w = Math.min(ROOM_W, Math.ceil(box.x + box.w + FIT_MARGIN)) - x;
  const h = Math.min(ROOM_H, Math.ceil(box.y + box.h + FIT_MARGIN)) - y;
  return w > 0 && h > 0 ? { x, y, w, h } : whole;
}
