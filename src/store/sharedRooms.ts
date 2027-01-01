// One room for several classes: what the room page does with it. A class's
// class.md says which shared room it has (`layout`), and that room's drawing is
// in layouts/. The drawing a class had to itself stays in its own files.

import { folderFinds } from "../lib/fs";
import { joinAnd } from "../lib/format";
import * as repo from "../lib/repo";
import { seatCount } from "../lib/roomArrangements";
import { Floor, carrySeats, classesWith, inOrder, isSameRoom, losingSeats, nameForRoom, safeRoomName, takenNames, whoHas } from "../lib/sharedRooms";
import { ClassInfo, SeatAssignment, Student } from "../lib/types";
import { takeBackSeats } from "../lib/undo";
import { guarded, inDataFolder, readAgain, useApp } from "./appStore";

const app = () => useApp.getState();

/** One after the other: a second tap, or an Undo, starts from what the first has done. */
let last: Promise<unknown> = Promise.resolve();
export function inTurn<T>(work: () => Promise<T>): Promise<T> {
  const mine = last.then(work, work);
  last = mine;
  return mine;
}

/** A class with the room it has now, its own or a shared one, and who sits where in it. */
export interface ClassRoom {
  info: ClassInfo;
  room: repo.ClassDrawing;
  seating: SeatAssignment[];
  students: Student[];
}

export interface Rooms {
  /** Every class whose files can be read. */
  classes: ClassRoom[];
  /** The rooms that classes share, and those that no class has yet. */
  shared: Array<{ name: string; room: repo.RoomDrawing }>;
}

/** Every room that has been drawn, and whose it is, as the files have it now. */
export async function loadRooms(): Promise<Rooms> {
  const { dataDir } = app();
  if (!dataDir) return { classes: [], shared: [] };
  const orNull = <T>(what: string, work: Promise<T>) =>
    work.catch((e) => {
      console.warn(`Couldn't read the room of ${what}`, e);
      return null;
    });
  const readClass = async (info: ClassInfo): Promise<ClassRoom> => {
    const [room, seating, students] = await Promise.all([
      repo.loadRoomOf(dataDir, info),
      repo.loadSeating(dataDir, info.name),
      repo.loadStudents(dataDir, info.name),
    ]);
    return { info, room, seating, students };
  };
  const [infos, names] = await Promise.all([repo.listClasses(dataDir), repo.listSharedRooms(dataDir)]);
  const [classes, shared] = await Promise.all([
    Promise.all(infos.map((info) => orNull(info.name, readClass(info)))),
    Promise.all(names.map((name) => orNull(name, repo.loadSharedRoom(dataDir, name).then((room) => room && { name, room })))),
  ]);
  const drawn = classes.filter((c) => c !== null).sort((a, b) => inOrder(a.info.name, b.info.name));
  return { classes: drawn, shared: shared.filter((r) => r !== null) };
}

/** A room that a class can have in place of its own. */
export interface RoomChoice {
  /** The shared room, or the class that has had it to itself. */
  of: repo.RoomOf;
  name: string;
  /** The classes that have it. */
  classes: ClassInfo[];
  room: repo.RoomDrawing;
  seats: number;
  /** How many of the class's students have a seat now, and wouldn't in it. */
  losing: number;
}

/** Every room that a class can have, the likely ones first: called what the class's own room is, then those that classes of this year have. */
export function roomChoices({ classes, shared }: Rooms, here: ClassRoom): RoomChoice[] {
  const { name, layout, room } = here.info;
  const taken = takenNames(shared.map((r) => r.name), classes.map((c) => c.info));
  const choice = (of: repo.RoomOf, called: string, users: ClassInfo[], drawing: repo.RoomDrawing): RoomChoice => ({
    of,
    name: called,
    classes: users,
    room: drawing,
    seats: seatCount(drawing.desks),
    losing: moveTo(here, called, drawing).losing,
  });
  const all = [
    ...shared.filter((r) => !isSameRoom(r.name, layout ?? "")).map((r) => choice({ shared: r.name }, r.name, classesWith(r.name, classes.map((c) => c.info)), r.room)),
    ...classes
      .filter((c) => c.info.name !== name && !c.info.layout && c.room.desks.length > 0)
      .map((c) => choice(c.info.name, nameForRoom(c.info, taken), [c.info], c.room)),
  ];
  const isLikely = (c: RoomChoice) => !!room.trim() && [c.name, ...c.classes.map((x) => x.room)].some((x) => isSameRoom(x, room));
  const rank = (c: RoomChoice) => (isLikely(c) ? 0 : 2) + (c.classes.some((x) => !x.archived) ? 0 : 1);
  return all.sort((a, b) => rank(a) - rank(b) || inOrder(a.name, b.name) || inOrder(a.classes[0]?.name ?? "", b.classes[0]?.name ?? ""));
}

const floor = ({ desks, config }: repo.RoomDrawing): Floor => ({ desks, front: config.frontEdge });

/** What changes for one class. */
interface Move {
  info: ClassInfo;
  /** The shared room it had, and the one it gets ("": its own drawing). */
  from: string;
  to: string;
  seating: { before: SeatAssignment[]; after: SeatAssignment[] };
  /** How many of its students have a seat now, and wouldn't. */
  losing: number;
  /** Its own drawing, where that changes. */
  own?: { before: repo.RoomDrawing; after: repo.RoomDrawing };
  /** The room is its own drawing, which the others are to share. */
  isTheirs?: boolean;
}

/** A class goes to another room, its students to the same seats as far as those are there. */
export function moveTo({ info, room, seating, students }: ClassRoom, to: string, drawing: repo.RoomDrawing): Move {
  const after = carrySeats(seating, floor(room), floor(drawing));
  const losing = losingSeats(seating, room.desks, after, drawing.desks);
  return { info, from: info.layout ?? "", to, seating: { before: seating, after }, losing: students.filter((s) => losing.has(s.id)).length };
}
/** A class that shared its room gets a copy of it for itself. */
async function moveOut(dataDir: string, { info, room, seating }: ClassRoom): Promise<Move> {
  const [desks, config] = await Promise.all([repo.loadDesks(dataDir, info.name), repo.loadRoomConfig(dataDir, info.name)]);
  return { info, from: info.layout ?? "", to: "", seating: { before: seating, after: seating }, losing: 0, own: { before: { desks, config }, after: room } };
}
/** A class's own drawing becomes the shared room `to`: nothing else changes for it. */
const moveWith = ({ info, seating }: ClassRoom, to: string): Move => ({ info, from: info.layout ?? "", to, seating: { before: seating, after: seating }, losing: 0, isTheirs: true });

/** Save it all, and read it again for the screen. A new shared room is `made`. */
async function carryOut(dataDir: string, label: string, moves: Move[], made: { name: string; room: repo.RoomDrawing } | null = null): Promise<void> {
  if (made) folderFinds().startAfresh(repo.sharedRoomDir(dataDir, made.name));
  // All at once: what can't be written is kept, and written with the next save that works.
  await guarded(label, () =>
    repo.allSaved([
      ...(made ? [repo.saveSharedRoom(dataDir, made.name, made.room)] : []),
      ...moves.flatMap(({ info, to, seating, own }) => [
        repo.saveClassInfo(dataDir, { ...info, layout: to }),
        ...(seating.after === seating.before ? [] : [repo.saveSeating(dataDir, info.name, seating.after)]),
        ...(own ? [repo.saveDesks(dataDir, info.name, own.after.desks), repo.saveRoomConfig(dataDir, info.name, own.after.config)] : []),
      ]),
    ]),
  );
  await readAgain();
}

/**
 * Give the classes back the rooms they had, from how things are now: a class
 * that has yet another room since stays there, and so does a student in a seat
 * given since. `made`: the room made for this goes again.
 */
const takeBack = (label: string, moves: Move[], made: string | null) => inTurn(() => takeBackNow(label, moves, made));
async function takeBackNow(label: string, moves: Move[], made: string | null): Promise<void> {
  const { dataDir } = app();
  if (!dataDir) return;
  const back = await Promise.all(
    moves.map(async (m): Promise<Move | null> => {
      const info = await repo.loadClassInfo(dataDir, m.info.name);
      if (!isSameRoom(info.layout ?? "", m.to)) return null;
      const [room, before] = await Promise.all([repo.loadRoomOf(dataDir, info), repo.loadSeating(dataDir, info.name)]);
      const after = takeBackSeats(before, m.seating.after, m.seating.before);
      // What has been changed in the room meanwhile was changed in this class's drawing.
      const own = m.isTheirs ? { before: room, after: room } : m.own && { before: m.own.after, after: m.own.before };
      return { info, from: m.to, to: m.from, seating: { before, after }, losing: 0, own };
    }),
  );
  await carryOut(dataDir, label, back.filter((m) => m !== null));
  // (It stays in the list of rooms, as one that no class has, if the data folder can't be reached just now.)
  if (made && app().folderStatus?.kind !== "copy" && classesWith(made, app().classes).length === 0) await removeRoom(dataDir, made).catch((e) => console.warn(`Couldn't remove the room ${made}`, e));
}

/** ". 3 students have no seat in it: 2 of 9A and 1 of 10C" */
function withoutSeats(moves: Move[]): string {
  const some = moves.filter((m) => m.losing > 0);
  const all = some.reduce((n, m) => n + m.losing, 0);
  return all ? `. ${all} ${all === 1 ? "student has" : "students have"} no seat in it: ${joinAnd(some.map((m) => `${m.losing} of ${m.info.name}`))}` : "";
}

const namesNow = async (dataDir: string) => takenNames(...(await Promise.all([repo.listSharedRooms(dataDir), repo.listClasses(dataDir)])));

function isTaken(name: string, rooms: string[]): boolean {
  const taken = rooms.find((r) => isSameRoom(r, name));
  if (taken) app().showToast(`There is already a room called ${taken}`);
  return !!taken;
}

/**
 * Have these classes, and no others, share the open class's room under this
 * name. A class that no longer does gets a copy of it. Resolves false if
 * nothing was changed; a message says why.
 */
export const shareRoom = (typed: string, chosen: string[]) => inTurn(() => share(typed, chosen));
async function share(typed: string, chosen: string[]): Promise<boolean> {
  const { dataDir, currentClass, sharedRoom, showToast } = app();
  const name = safeRoomName(typed);
  if (!dataDir || !currentClass || !name) return false;
  if (!sharedRoom && isTaken(name, await namesNow(dataDir))) return false;
  const isRenamed = !!sharedRoom && name !== sharedRoom;
  if (isRenamed && !(await renameRoom(sharedRoom, name))) return false;

  const { classes } = await loadRooms();
  const here = classes.find((c) => c.info.name === currentClass);
  if (!here) return false;
  const moves: Move[] = sharedRoom ? [] : [moveWith(here, name)];
  for (const c of classes) {
    if (c === here) continue;
    const isIn = isSameRoom(c.info.layout ?? "", name);
    const isChosen = chosen.includes(c.info.name);
    if (isChosen && !isIn) moves.push(moveTo(c, name, here.room));
    if (!isChosen && isIn) moves.push(await moveOut(dataDir, c));
  }
  if (moves.length === 0) {
    if (isRenamed) showToast(`The room is called ${name} now`);
    return true;
  }
  const label = `the room ${name}`;
  const made = sharedRoom ? null : { name, room: here.room };
  await carryOut(dataDir, label, moves, made);
  const all = whoHas(name, app().classes, currentClass);
  showToast((all.length > 1 ? `${name} is one room for ${joinAnd(all)} now` : `Only ${currentClass} has the room ${name} now`) + withoutSeats(moves), {
    label: "Undo",
    run: () => void takeBack(label, moves, made?.name ?? null),
  });
  return true;
}

/**
 * Have the open class use a room that has been drawn: a shared one, or another
 * class's own, which the two then share. Resolves false if it can't be read
 * just now; a message says so.
 */
export const chooseRoom = (of: repo.RoomOf) => inTurn(() => choose(of));
async function choose(of: repo.RoomOf): Promise<boolean> {
  const { dataDir, currentClass, showToast } = app();
  if (!dataDir || !currentClass) return false;
  const { classes, shared } = await loadRooms();
  const here = classes.find((c) => c.info.name === currentClass);
  const theirs = typeof of === "string" ? classes.find((c) => c.info.name === of) : undefined;
  // (A class that shares its room by now has that one.)
  const known = typeof of === "string" ? theirs?.info.layout : of.shared;
  const owner = known ? undefined : theirs;
  const room = known ? shared.find((r) => isSameRoom(r.name, known))?.room : owner?.room;
  if (!here || !room) {
    showToast(`Couldn't read ${typeof of === "string" ? `the room of ${of}` : `the room ${of.shared}`}. This class's room is as it was`);
    return false;
  }
  const name = known || nameForRoom(owner!.info, await namesNow(dataDir));
  if (isSameRoom(here.info.layout ?? "", name)) return true;
  const moves = [moveTo(here, name, room), ...(owner ? [moveWith(owner, name)] : [])];
  const label = `the room ${name}`;
  await carryOut(dataDir, label, moves, owner ? { name, room } : null);
  const others = whoHas(name, app().classes, currentClass).filter((c) => c !== currentClass);
  showToast(`${currentClass} ${others.length ? `shares ${name} with ${joinAnd(others)} now` : `has the room ${name} now`}${withoutSeats(moves)}`, {
    label: "Undo",
    run: () => void takeBack(label, moves, owner ? name : null),
  });
  return true;
}

/** Give the open class the room it shares for itself: a copy, or its own drawing if the shared one can't be read. */
export const ownRoom = () => inTurn(own);
async function own(): Promise<boolean> {
  const { dataDir, currentClass, lostRoom, showToast } = app();
  if (!dataDir || !currentClass) return false;
  const here = (await loadRooms()).classes.find((c) => c.info.name === currentClass);
  if (!here?.info.layout) return false;
  const { info, seating } = here;
  const move: Move = lostRoom ? { info, from: lostRoom, to: "", seating: { before: seating, after: seating }, losing: 0 } : await moveOut(dataDir, here);
  const label = `the room of ${currentClass}`;
  await carryOut(dataDir, label, [move]);
  showToast(`${currentClass} has a room of its own now. What you change in it changes for no other class`, {
    label: "Undo",
    run: () => void takeBack(label, [move], null),
  });
  return true;
}

/** Give a shared room another name, with its classes. Resolves false if it has kept the old one; a message says why. */
export async function renameRoom(from: string, to: string): Promise<boolean> {
  const { dataDir, folderStatus, showToast } = app();
  if (!dataDir || (folderStatus && folderStatus.kind !== "batched")) return false;
  const names = await namesNow(dataDir);
  if (isTaken(to, names.filter((n) => !isSameRoom(n, from)))) return false;
  let isRenamed = false;
  try {
    // Moves a folder: done in the data folder itself, not sent file by file.
    await inDataFolder(async () => {
      const users = classesWith(from, await repo.listClasses(dataDir));
      await repo.renameSharedRoom(dataDir, from, to);
      isRenamed = true;
      await guarded(`the room ${to}`, () => repo.allSaved(users.map((c) => repo.saveClassInfo(dataDir, { ...c, layout: to }))));
    });
  } catch (e) {
    console.error(`Couldn't rename the room ${from}`, e);
    if (!isRenamed) showToast(`Couldn't rename ${from}. Is one of its files open in another program?`);
  }
  if (isRenamed) await readAgain();
  return isRenamed;
}

/** Take a room out of the data folder and off the list. Resolves false if the folder can't be reached just now. */
async function removeRoom(dataDir: string, name: string): Promise<boolean> {
  try {
    // Moves a folder: done in the data folder itself, not sent file by file.
    return !!(await inDataFolder(async () => repo.deleteSharedRoom(dataDir, name).then(() => true)));
  } finally {
    await repo.listSharedRooms(dataDir).then((sharedRooms) => useApp.setState({ sharedRooms }), () => {});
  }
}

/** Delete a room that no class has. Resolves false if it's still there; a message says why. */
export async function deleteRoom(name: string): Promise<boolean> {
  const { dataDir, folderStatus, showToast } = app();
  if (!dataDir || (folderStatus && folderStatus.kind !== "batched")) return false;
  const users = classesWith(name, await repo.listClasses(dataDir));
  if (users.length > 0) {
    showToast(`${joinAnd(users.map((c) => c.name + (c.archived ? " (archived)" : "")))} still ${users.length === 1 ? "has" : "have"} the room ${name}`);
    return false;
  }
  try {
    return await removeRoom(dataDir, name);
  } catch (e) {
    console.error(`Couldn't delete the room ${name}`, e);
    // Already gone (deleted on another computer, say) is what was wanted.
    if (!app().sharedRooms.includes(name)) return true;
    showToast(`Couldn't delete the room ${name}. It's still there`);
    return false;
  }
}
