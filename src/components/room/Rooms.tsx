import { ReactNode, useEffect, useMemo, useState } from "react";
import { joinAnd } from "../../lib/format";
import { seatCount } from "../../lib/roomArrangements";
import { inOrder, isSameRoom, nameForRoom, safeRoomName, takenNames, whoHas } from "../../lib/sharedRooms";
import { seatsInRoom } from "../../lib/seating";
import { NEEDS_DATA_FOLDER, lookForRoom, useApp, useAppPick, useWorkingFromCopy } from "../../store/appStore";
import { ClassRoom, RoomChoice, Rooms, chooseRoom, deleteRoom, loadRooms, moveTo, ownRoom, roomChoices, shareRoom } from "../../store/sharedRooms";
import Icon from "../Icon";
import Modal from "../Modal";
import { RoomPicture } from "./pictures";

// Which classes have the room that's on screen, and the other rooms that the
// open class can have.

const counted = (n: number, one: string) => `${n} ${n === 1 ? one : `${one}s`}`;

/** Every room that's been drawn, and whose it is: null until that's read. Read again whenever a class gets another one. */
export function useRooms(): Rooms | null {
  const { dataDir, classes, sharedRooms } = useAppPick("dataDir", "classes", "sharedRooms");
  const [rooms, setRooms] = useState<Rooms | null>(null);
  useEffect(() => {
    let isLatest = true;
    loadRooms().then(
      (now) => isLatest && setRooms(now),
      (e) => console.warn("Couldn't read the rooms", e),
    );
    return () => {
      isLatest = false;
    };
  }, [dataDir, classes, sharedRooms]);
  return rooms;
}

/** The open class, with its room as it is on screen. */
function useHere(): ClassRoom | null {
  const { classes, currentClass, desks, roomConfig, sharedRoom, lostRoom, seating, students } = useAppPick(
    "classes",
    "currentClass",
    "desks",
    "roomConfig",
    "sharedRoom",
    "lostRoom",
    "seating",
    "students",
  );
  return useMemo(() => {
    const info = classes.find((c) => c.name === currentClass);
    return info ? { info, room: { desks, config: roomConfig, shared: sharedRoom, lost: lostRoom }, seating, students } : null;
  }, [classes, currentClass, desks, roomConfig, sharedRoom, lostRoom, seating, students]);
}

/** The rooms that the open class can have in place of this one. */
export function useRoomChoices(rooms: Rooms | null): RoomChoice[] {
  const here = useHere();
  return useMemo(() => (rooms && here ? roomChoices(rooms, here) : []), [rooms, here]);
}

/** Room options: who has this room, and the ways to change that. */
export function RoomClasses({ hasChoices, close, onShare, onChoose }: { hasChoices: boolean; close: () => void; onShare: () => void; onChoose: () => void }) {
  const { classes, currentClass, sharedRoom, lostRoom, desks } = useAppPick("classes", "currentClass", "sharedRoom", "lostRoom", "desks");
  const hasOthers = classes.some((c) => c.name !== currentClass && !c.archived);
  if (!currentClass || (!hasOthers && !hasChoices && !sharedRoom && !lostRoom)) return null;
  const all = sharedRoom ? whoHas(sharedRoom, classes, currentClass) : [currentClass];
  const button = (label: ReactNode, run: () => void) => (
    <button
      onClick={() => {
        close();
        run();
      }}
    >
      {label}
    </button>
  );
  return (
    <div className="room-classes">
      <h3>Classes in this room</h3>
      {lostRoom ? (
        <>
          <p>
            {lostRoom} can&rsquo;t be opened just now. Until it&rsquo;s back, {currentClass} has this drawing of its own.
          </p>
          {button("Look again", () => void lookForRoom())}
          {hasChoices && button("Use another room…", onChoose)}
          {button("Keep this drawing", () => void ownRoom())}
        </>
      ) : (
        <>
          <p>{all.length > 1 ? `${joinAnd(all)} share this room.` : `Only ${currentClass} has this room.`}</p>
          {sharedRoom
            ? button("Classes that use this room…", onShare)
            : hasOthers && desks.length > 0 && button("Share with other classes…", onShare)}
          {hasChoices && button("Use another room…", onChoose)}
          {all.length > 1 && button(`Give ${currentClass} its own copy`, () => void ownRoom())}
        </>
      )}
    </div>
  );
}

/** What ticking a class, or leaving it out, means for it. */
function Meaning({ of: c, here, isIn, isTicked }: { of: ClassRoom; here: ClassRoom; isIn: boolean; isTicked: boolean }) {
  if (isIn && !isTicked) return <span>Gets a copy of its own</span>;
  if (!isTicked) {
    const { shared, desks } = c.room;
    return <span>{shared ? `Has ${shared} now` : desks.length ? `Has its own drawing, ${counted(seatCount(desks), "seat")}` : "No desks yet"}</span>;
  }
  const seats = seatCount(here.room.desks);
  const { losing } = isIn ? { losing: 0 } : moveTo(c, "", here.room);
  const all = c.students.length;
  const wrong = [losing ? `${losing} of ${counted(all, "student")} ${losing === 1 ? "loses" : "lose"} their seat` : "", all > seats ? `${counted(all, "student")} for ${counted(seats, "seat")}` : ""].filter(Boolean);
  if (wrong.length) return <span className="warn">{wrong.join(" · ")}</span>;
  if (!isIn && seatsInRoom(c.seating, c.room.desks).length) return <span>Everyone keeps their seat</span>;
  return <span>{all ? counted(all, "student") : "No students yet"}</span>;
}

/** Which classes share the room on screen, and what it's called. */
export function ClassesDialog({ rooms, onClose }: { rooms: Rooms; onClose: () => void }) {
  const here = useHere();
  const { classes, sharedRoom, sharedRooms } = useAppPick("classes", "sharedRoom", "sharedRooms");
  const [name, setName] = useState(() => sharedRoom ?? (here ? nameForRoom(here.info, takenNames(sharedRooms, classes)) : ""));
  const isIn = (layout?: string) => !!sharedRoom && isSameRoom(layout ?? "", sharedRoom);
  const [ticked, setTicked] = useState(() => new Set(classes.filter((c) => isIn(c.layout)).map((c) => c.name)));
  const [isSaving, setSaving] = useState(false);
  // Giving a room that's there another name moves its folder.
  const isNameFixed = useWorkingFromCopy() && !!sharedRoom;
  if (!here) return null;

  // The likely ones first: those in the room, then those whose own room is called the same.
  const rank = (c: (typeof classes)[number]) => (isIn(c.layout) ? 0 : here.info.room.trim() && isSameRoom(c.room, here.info.room) ? 1 : 2);
  const others = classes.filter((c) => c.name !== here.info.name && (!c.archived || isIn(c.layout))).sort((a, b) => rank(a) - rank(b) || inOrder(a.name, b.name));
  const canSave = !isSaving && !!safeRoomName(name) && (!!sharedRoom || others.some((c) => ticked.has(c.name)));
  const save = async () => {
    if (!canSave) return;
    setSaving(true);
    const isDone = await shareRoom(name, others.flatMap((c) => (ticked.has(c.name) ? [c.name] : [])));
    // (It says why it couldn't: the name is another room's, say.)
    if (isDone) onClose();
    else setSaving(false);
  };
  return (
    <Modal title="Classes that use this room" className="rooms-dialog" onClose={onClose}>
      <p className="muted">They share one drawing: what you change in it for one class changes for all of them. Each class keeps its own seating plans.</p>
      <label className="room-name">
        Name of the room{isNameFixed ? ` (${NEEDS_DATA_FOLDER.toLowerCase()})` : ""}
        <input
          value={name}
          disabled={isNameFixed}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== "Enter") return;
            // Closing hands the focus back to the button behind, which this key would then press.
            e.preventDefault();
            void save();
          }}
        />
      </label>
      <ul className="room-list" aria-label="Classes">
        <li>
          <div className="room-class">
            <Icon name="check" size={20} />
            <b>{here.info.name}</b>
            <span>This class</span>
          </div>
        </li>
        {others.map((c) => {
          const read = rooms.classes.find((r) => r.info.name === c.name);
          return (
            <li key={c.name}>
              <label className="room-class">
                <input
                  type="checkbox"
                  checked={ticked.has(c.name)}
                  disabled={!read}
                  onChange={(e) => {
                    const next = new Set(ticked);
                    if (e.target.checked) next.add(c.name);
                    else next.delete(c.name);
                    setTicked(next);
                  }}
                />
                <b>
                  {c.name}
                  {c.archived ? " (archived)" : ""}
                </b>
                {read ? <Meaning of={read} here={here} isIn={isIn(c.layout)} isTicked={ticked.has(c.name)} /> : <span>Its files can&rsquo;t be read just now</span>}
              </label>
            </li>
          );
        })}
      </ul>
      <div className="actions">
        <button onClick={onClose}>Cancel</button>
        <button className="primary" disabled={!canSave} onClick={() => void save()}>
          {sharedRoom ? "Save" : "Share this room"}
        </button>
      </div>
    </Modal>
  );
}

const whose = (c: RoomChoice) => c.classes.map((x) => x.name + (x.archived ? " (archived)" : ""));

/** The rooms that the open class can have in place of this one. */
export function RoomsDialog({ choices, onClose }: { choices: RoomChoice[]; onClose: () => void }) {
  const currentClass = useApp((s) => s.currentClass);
  const confirmDialog = useApp((s) => s.confirmDialog);
  const fromCopy = useWorkingFromCopy();
  const [isBusy, setBusy] = useState(false);
  const choose = async (c: RoomChoice) => {
    setBusy(true);
    if (await chooseRoom(c.of)) onClose();
    else setBusy(false);
  };
  const remove = async (name: string) => {
    if (await confirmDialog({ title: `Delete the room ${name}?`, body: "No class has it. This can't be undone.", confirmLabel: "Delete room", danger: true })) await deleteRoom(name);
  };
  return (
    <Modal title="Use another room" className="rooms-dialog" onClose={onClose}>
      <p className="muted">{currentClass} then shares it with the classes that have it. Its students keep their seats where the desks are the same.</p>
      {choices.length === 0 && <p>There is no other room yet.</p>}
      <ul className="room-list" aria-label="Rooms">
        {choices.map((c) => (
          <li key={JSON.stringify(c.of)}>
            <button className="room-row" disabled={isBusy} onClick={() => void choose(c)}>
              <RoomPicture desks={c.room.desks} />
              <span className="room-row-words">
                <b>{c.name}</b>
                <small>{[c.classes.length ? joinAnd(whose(c)) : "No class yet", counted(c.seats, "seat")].join(" · ")}</small>
                {c.losing > 0 && <small className="warn">{counted(c.losing, "student")} would lose their seat</small>}
              </span>
            </button>
            {c.classes.length === 0 && (
              <button className="icon-btn" title={fromCopy ? NEEDS_DATA_FOLDER : `Delete the room ${c.name}`} aria-label={`Delete the room ${c.name}`} disabled={fromCopy} onClick={() => void remove(c.name)}>
                <Icon name="delete" size={20} />
              </button>
            )}
          </li>
        ))}
      </ul>
      <div className="actions">
        <button onClick={onClose}>Cancel</button>
      </div>
    </Modal>
  );
}

/** As many as the start panel lists. */
const FEW = 3;

/** For a class without desks: the rooms that are there already. */
export function DrawnRooms({ choices, onMore }: { choices: RoomChoice[]; onMore: () => void }) {
  const drawn = choices.filter((c) => c.seats > 0);
  if (drawn.length === 0) return null;
  return (
    <div className="room-drawn">
      <h3>Use a room you&rsquo;ve already drawn</h3>
      {drawn.slice(0, FEW).map((c) => (
        <button key={JSON.stringify(c.of)} className="room-row" onClick={() => void chooseRoom(c.of)}>
          <RoomPicture desks={c.room.desks} />
          <b>{c.name}</b>
          <span>{whose(c).join(", ") || "No class yet"}</span>
        </button>
      ))}
      {drawn.length > FEW && (
        <button className="text" onClick={onMore}>
          More rooms…
        </button>
      )}
    </div>
  );
}
