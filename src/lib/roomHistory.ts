// Undo and redo for the room page. A step is what one change did to each desk
// it touched, not a copy of the whole room, and it's taken back from the room
// as it is now: what has changed since on another computer stays.

import { Desk, RoomConfig } from "./types";

export interface Room {
  desks: Desk[];
  config: RoomConfig;
}

interface DeskChange {
  id: string;
  /** The desk before and after the step; null where it wasn't in the room. */
  before: Desk | null;
  after: Desk | null;
  /** Its place in the list where it was in the room, to go back to. */
  at: number;
}

export interface RoomStep {
  desks: DeskChange[];
  /** The room's settings that it changed, as they were before and after. */
  before: Partial<RoomConfig>;
  after: Partial<RoomConfig>;
}

type Side = "before" | "after";

/** What goes back as one: a desk that was moved elsewhere since isn't given half of its old place. */
const PARTS: Array<Array<keyof Desk>> = [["x", "y", "w", "h", "rotation"], ["shape"], ["label"], ["color"], ["textColor"], ["stripColor"], ["number"]];

const isSamePart = (a: Desk, b: Desk, part: Array<keyof Desk>) => part.every((key) => a[key] === b[key]);
const isSameDesk = (a: Desk, b: Desk) => PARTS.every((part) => isSamePart(a, b, part));
const isSameValue = (a: unknown, b: unknown) => a === b || JSON.stringify(a) === JSON.stringify(b);

/** What a change does, or null when it does nothing. */
export function stepBetween(before: Room, after: Room): RoomStep | null {
  const step: RoomStep = { desks: [], before: {}, after: {} };
  const was = new Map(before.desks.map((d, at) => [d.id, { d, at }]));
  const is = new Map(after.desks.map((d, at) => [d.id, { d, at }]));
  for (const [id, { d, at }] of was) {
    const to = is.get(id)?.d ?? null;
    if (!to || !isSameDesk(d, to)) step.desks.push({ id, before: d, after: to, at });
  }
  for (const [id, { d, at }] of is) if (!was.has(id)) step.desks.push({ id, before: null, after: d, at });
  for (const key of Object.keys(after.config) as Array<keyof RoomConfig>) {
    if (isSameValue(before.config[key], after.config[key])) continue;
    Object.assign(step.before, { [key]: before.config[key] });
    Object.assign(step.after, { [key]: after.config[key] });
  }
  return step.desks.length || Object.keys(step.after).length ? step : null;
}

/** Two steps, one after the other, as one: a desk held down with an arrow key goes back in one go. Null if the second undid the first. */
export function joined(first: RoomStep, second: RoomStep): RoomStep | null {
  const desks = new Map(first.desks.map((c) => [c.id, c]));
  for (const c of second.desks) {
    const from = desks.get(c.id);
    desks.set(c.id, from ? { ...c, before: from.before, at: from.before ? from.at : c.at } : c);
  }
  const step: RoomStep = {
    desks: [...desks.values()].filter((c) => (c.before && c.after ? !isSameDesk(c.before, c.after) : c.before !== c.after)),
    before: { ...second.before, ...first.before },
    after: { ...first.after, ...second.after },
  };
  for (const key of Object.keys(step.after) as Array<keyof RoomConfig>) {
    if (!isSameValue(step.before[key], step.after[key])) continue;
    delete step.before[key];
    delete step.after[key];
  }
  return step.desks.length || Object.keys(step.after).length ? step : null;
}

/** The room now with a step taken back ("before") or done again ("after"). Whatever isn't as the step left it stays. */
export function stepTo(now: Room, step: RoomStep, to: Side): Room {
  const from: Side = to === "before" ? "after" : "before";
  const changes = new Map(step.desks.map((c) => [c.id, c]));
  const desks = now.desks.flatMap((d) => {
    const change = changes.get(d.id);
    const [left, wanted] = [change?.[from], change?.[to]];
    if (!change || !left) return [d];
    if (!wanted) return isSameDesk(d, left) ? [] : [d];
    const next = { ...d };
    for (const part of PARTS) if (isSamePart(d, left, part)) Object.assign(next, Object.fromEntries(part.map((key) => [key, wanted[key]])));
    return [next];
  });
  const there = new Set(desks.map((d) => d.id));
  for (const c of [...step.desks].sort((a, b) => a.at - b.at)) {
    const wanted = c[to];
    if (wanted && !c[from] && !there.has(c.id)) desks.splice(Math.min(c.at, desks.length), 0, wanted);
  }
  const config = { ...now.config };
  for (const key of Object.keys(step[to]) as Array<keyof RoomConfig>) {
    if (isSameValue(now.config[key], step[from][key])) Object.assign(config, { [key]: step[to][key] });
  }
  return { desks, config };
}
