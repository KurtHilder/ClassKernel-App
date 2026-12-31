// The room page's changes. Each is saved at once, and can be taken back, step
// by step, for as long as the app is open: also after a trip to another page.

import { create } from "zustand";
import { Room, RoomStep, joined, stepBetween, stepTo } from "../lib/roomHistory";
import { withDeskNumbers } from "../lib/tables";
import { useApp } from "./appStore";

/** Steps kept. */
const HISTORY = 100;
/** Two changes of one kind (a key held down) within this time are one step. */
const MERGE_MS = 1000;

interface RoomEdits {
  /** The room the steps were made in: in another one there is nothing to take back. */
  room: string;
  past: RoomStep[];
  future: RoomStep[];
  lastKey: string | null;
  lastAt: number;
}

const useRoomEdits = create<RoomEdits>(() => ({ room: "", past: [], future: [], lastKey: null, lastAt: 0 }));

type Where = Pick<ReturnType<typeof useApp.getState>, "dataDir" | "currentClass" | "sharedRoom">;
/** A room that classes share is the same room in each of them. */
const roomId = ({ dataDir, currentClass, sharedRoom }: Where) => JSON.stringify([dataDir, sharedRoom ? { shared: sharedRoom } : currentClass]);

// The same drawing, kept somewhere else from now on (other classes share it, or this one has its own copy): its steps go along.
useApp.subscribe((now, was) => {
  if (now.sharedRoom === was.sharedRoom || now.currentClass !== was.currentClass || now.dataDir !== was.dataDir) return;
  const room = ({ desks, roomConfig }: typeof now): Room => ({ desks, config: roomConfig });
  if (useRoomEdits.getState().room === roomId(was) && !stepBetween(room(was), room(now))) useRoomEdits.setState({ room: roomId(now) });
});

function edits(): RoomEdits {
  const room = roomId(useApp.getState());
  const now = useRoomEdits.getState();
  return now.room === room ? now : { room, past: [], future: [], lastKey: null, lastAt: 0 };
}

const roomNow = (): Room => ({ desks: useApp.getState().desks, config: useApp.getState().roomConfig });

/** Put the room as it should be, saving only what changed. False if nothing did. */
function put(next: Room): RoomStep | null {
  const app = useApp.getState();
  const step = stepBetween(roomNow(), next);
  if (step?.desks.length) void app.setDesks(next.desks);
  if (step && Object.keys(step.after).length) void app.setRoomConfig(next.config);
  return step;
}

/** Change the room, as one step for Undo. Changes with the same `key`, made quickly after each other, are one. */
export function changeRoom(change: Partial<Room>, key: string | null = null): void {
  const before = edits();
  const now = roomNow();
  // A number that a saved lesson has isn't given to another desk, so the seating history stays right.
  const history = useApp.getState().lessons.map((l) => l.deskLabel);
  const step = put({ config: change.config ?? now.config, desks: withDeskNumbers(change.desks ?? now.desks, history) });
  if (!step) return;
  const at = Date.now();
  const last = before.past[before.past.length - 1];
  const isMore = key !== null && key === before.lastKey && at - before.lastAt < MERGE_MS && !!last;
  const whole = isMore ? joined(last, step) : step;
  const past = isMore ? before.past.slice(0, -1) : before.past;
  useRoomEdits.setState({ ...before, past: whole ? [...past, whole].slice(-HISTORY) : past, future: [], lastKey: key, lastAt: at });
}

/** Take the last step back, or do it again. A step that no longer changes anything (undone on another computer) is passed over. */
function go(to: "before" | "after"): boolean {
  let { past, future, ...rest } = edits();
  for (;;) {
    const step = to === "before" ? past[past.length - 1] : future[0];
    if (!step) return false;
    if (to === "before") [past, future] = [past.slice(0, -1), [step, ...future]];
    else [past, future] = [[...past, step], future.slice(1)];
    useRoomEdits.setState({ ...rest, past, future, lastKey: null });
    const next = stepTo(roomNow(), step, to);
    if (put({ ...next, desks: withDeskNumbers(next.desks) })) return true;
  }
}
export const undoRoom = () => go("before");
export const redoRoom = () => go("after");

/** Whether there is something to take back, or to do again, in the room now open. */
export function useRoomUndo(): { canUndo: boolean; canRedo: boolean } {
  const room = useApp(roomId);
  const canUndo = useRoomEdits((e) => e.room === room && e.past.length > 0);
  const canRedo = useRoomEdits((e) => e.room === room && e.future.length > 0);
  return { canUndo, canRedo };
}
