import { ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { joinAnd, joinFew } from "../../lib/format";
import { newId } from "../../lib/id";
import { displayStudentName, seatSurname } from "../../lib/privacy";
import { ViewBox, seenBox } from "../../lib/room";
import { Arrangement, Placed, arranged, fitted, rowsBeside, seatCount, suggested, suggestedRows, teacherSpot } from "../../lib/roomArrangements";
import { BOARD, FIRST_ROW, copyShift, dragged, freeSpot, isFixture, linedUp, nudged, resized, shifted, turned, wallOf, wallSpot } from "../../lib/roomGeometry";
import { seatedInPlan, seatsInRoom, wouldLoseSeats } from "../../lib/seating";
import { classesWith } from "../../lib/sharedRooms";
import { isTyping, overlayUp } from "../../lib/shortcuts";
import { itemName } from "../../lib/tables";
import { DEFAULT_DESK_SIZES, Desk, DeskShape, SEAT_COUNTS, Student } from "../../lib/types";
import { useApp, useAppPick } from "../../store/appStore";
import { changeRoom, readOtherLessons, redoRoom, undoRoom, useRoomUndo } from "../../store/roomEdit";
import Icon from "../Icon";
import AddColumn from "./AddColumn";
import { RowsPanel, StartPanel } from "./Arrange";
import DeskBar, { BarMenu, DeskActions } from "./DeskBar";
import { useRoomPageOrigin } from "./origin";
import PartFrame, { PartOutline, partRound } from "./PartFrame";
import RoomFloor, { Draft, FloorHandle } from "./RoomFloor";
import RoomOptions from "./RoomOptions";
import { ClassesDialog, DrawnRooms, RoomClasses, RoomsDialog, useRoomChoices, useRooms } from "./Rooms";
import SeatCount from "./SeatCount";

const NONE: ReadonlySet<string> = new Set();

const deskOf = (placed: Placed, id = newId("d")): Desk => ({ ...placed, id, label: "", color: "", textColor: "", stripColor: "", number: 0 });

/** Which way round a new item stands: as the desks do, or else facing the front. A door, a window or a label is put its own way. */
function turnOf(shape: DeskShape, desks: Desk[], isSideways: boolean): number {
  if (shape === "door" || shape === "window" || shape === "label") return 0;
  const last = desks.filter((d) => SEAT_COUNTS[d.shape] > 0).pop();
  return last ? last.rotation : isSideways ? 90 : 0;
}

/**
 * The room as it stands, drawn: the desks and all else in it. The toolbar and
 * the column beside the room hold still, and the room keeps its place whatever
 * is picked; what can be done with a desk shows beside the desk.
 */
export default function RoomPage() {
  const { desks, roomConfig: config, students, seating, userPrefs, classes, currentClass, sharedRoom, confirmDialog, showToast } = useAppPick(
    "desks",
    "roomConfig",
    "students",
    "seating",
    "userPrefs",
    "classes",
    "currentClass",
    "sharedRoom",
    "confirmDialog",
    "showToast",
  );
  const isActive = useApp((s) => s.view === "layout");
  const origin = useRoomPageOrigin((r) => r.origin);
  const { canUndo, canRedo } = useRoomUndo();
  const front = config.frontEdge;
  const floor = useRef<FloorHandle>(null);
  const page = useRef<HTMLDivElement>(null);

  const [picked, setPicked] = useState(NONE);
  /** Several can be picked one by one, without a key held down. */
  const [isSeveral, setSeveral] = useState(false);
  const [menu, setMenu] = useState<BarMenu | null>(null);
  /** Desks being dragged, saved when they're let go. */
  const [draft, setDraft] = useState<Draft | null>(null);
  const [isBusy, setBusy] = useState(false);
  /** A name being typed, saved when it's done. */
  const [typed, setTyped] = useState<{ id: string; label: string } | null>(null);
  /** The item being dragged in from the Add column. */
  const added = useRef<Desk | null>(null);
  /** Rows to add, being chosen. */
  const [rows, setRows] = useState<Arrangement | null>(null);
  /** The part of the room that Seats and Lesson show, being chosen. */
  const [part, setPart] = useState<ViewBox | null>(null);
  const [arrangement, setArrangement] = useState(() => suggested("rows", students.length, front));
  /** The teacher starts with an empty room rather than a ready arrangement. */
  const [isFromEmpty, setFromEmpty] = useState(false);
  const isStarting = desks.length === 0 && !isFromEmpty && !part;

  // Other classes: those that share this room, and the rooms of the rest.
  const rooms = useRooms();
  const choices = useRoomChoices(rooms);
  const [asking, setAsking] = useState<"classes" | "rooms" | null>(null);
  const sharing = useMemo(
    () => (rooms && sharedRoom ? classesWith(sharedRoom, classes) : []).flatMap((c) => rooms!.classes.filter((r) => r.info.name === c.name && c.name !== currentClass && !c.archived)),
    [rooms, sharedRoom, classes, currentClass],
  );
  useEffect(() => void readOtherLessons(), [sharedRoom, classes]);

  const shown = useMemo(() => {
    if (typed) return desks.map((d) => (d.id === typed.id ? { ...d, label: typed.label } : d));
    // The ones on the move pass over the others.
    const moved = new Set(draft?.desks.map((d) => d.id));
    return draft ? [...desks.filter((d) => !moved.has(d.id)), ...draft.desks] : desks;
  }, [desks, draft, typed]);
  const pickedDesks = shown.filter((d) => picked.has(d.id));
  /** The new one in hand is the one that stands out. */
  const inHand = draft && added.current ? new Set([added.current.id]) : picked;

  const start = useMemo(() => fitted(arrangement, front), [arrangement, front]);
  const more = useMemo(() => rows && fitted(rows, front), [rows, front]);
  const beside = useMemo(() => (more ? rowsBeside(more, desks, front) : null), [more, desks, front]);
  const preview = useMemo(() => (isStarting ? arranged(start, front) : (beside ?? [])).map((p, i) => deskOf(p, `preview-${i}`)), [isStarting, start, beside, front]);

  // Who sits where: the plan that Seats and Lesson open with.
  const byId = useMemo(() => new Map(students.map((s) => [s.id, s])), [students]);
  const seated = useMemo(() => {
    const plan = [...new Set(seating.map((s) => s.planName))].sort()[0] ?? "";
    return seatedInPlan(seating, plan, byId, desks);
  }, [seating, byId, desks]);
  const nameOf = useMemo(() => {
    const style = userPrefs.seatNameStyle;
    const count = new Map<string, number>();
    for (const s of students) count.set(s.firstName.trim(), (count.get(s.firstName.trim()) ?? 0) + 1);
    return (s: Student) => {
      const first = s.firstName.trim() || displayStudentName(s, style);
      const isShared = (count.get(s.firstName.trim()) ?? 0) > 1 && seatSurname(s, style);
      return isShared ? displayStudentName(s, "firstInitial") : first;
    };
  }, [students, userPrefs.seatNameStyle]);
  const seatNames = useMemo(() => new Map(seated.map((s) => [`${s.deskId}|${s.seatIndex}`, nameOf(byId.get(s.studentId)!)])), [seated, byId, nameOf]);

  // Another room for this class: nothing half done goes along into it.
  const [inRoom, setInRoom] = useState(sharedRoom);
  if (inRoom !== sharedRoom) {
    setInRoom(sharedRoom);
    setPicked(NONE);
    setSeveral(false);
    setMenu(null);
    setRows(null);
    setPart(null);
    setFromEmpty(false);
  }

  const pick = (ids: ReadonlySet<string>) => {
    setPicked(ids);
    setMenu(null);
  };
  /** Picked on their own, whatever was being picked. */
  const pickOnly = (all: Desk[]) => {
    setSeveral(false);
    pick(new Set(all.map((d) => d.id)));
  };
  /** Of the picked ones, those that move: doors and windows stay on their wall when desks are moved. */
  const movable = (ids: ReadonlySet<string>) => {
    const all = desks.filter((d) => ids.has(d.id));
    return all.every(isFixture) ? all : all.filter((d) => !isFixture(d) || !wallOf(d));
  };
  /** Put the changed ones in the place of what they were. */
  const change = (all: Desk[], key?: string) => {
    const by = new Map(all.map((d) => [d.id, d]));
    changeRoom({ desks: useApp.getState().desks.map((d) => by.get(d.id) ?? d) }, key);
  };
  const putIn = (all: Desk[]) => changeRoom({ desks: [...useApp.getState().desks, ...all] });

  const add = (shape: DeskShape) => {
    const at = { shape, x: 0, y: 0, ...DEFAULT_DESK_SIZES[shape], rotation: turnOf(shape, desks, front === "left" || front === "right") };
    const { w, h, x, y } = seenBox(at);
    const inView = floor.current?.visibleBox() ?? undefined;
    const from = shape === "teacher" ? BOARD : FIRST_ROW;
    const spot = freeSpot(desks, { w, h }, front, from, inView) ?? freeSpot(desks, { w, h }, front, from);
    const desk =
      shape === "door" || shape === "window" ? wallSpot(deskOf(at), desks, front)
      : ((shape === "teacher" && teacherSpot(desks, front)) || null) ?? (spot && { ...at, x: spot.x - x, y: spot.y - y });
    if (!desk) return showToast("There's no free place for that. Move or delete something first");
    keepNew(deskOf(desk));
  };
  const keepNew = (desk: Desk) => {
    putIn([desk]);
    pickOnly([desk]);
    if (desk.shape === "label") setMenu("name");
  };
  const dragNew = (shape: DeskShape, clientX: number, clientY: number) => {
    const at = floor.current?.pointAt(clientX, clientY);
    setBusy(!!at);
    if (!at) {
      setDraft(null);
      return false;
    }
    if (added.current?.shape !== shape) {
      const size = DEFAULT_DESK_SIZES[shape];
      added.current = deskOf({ shape, x: 450 - size.w / 2, y: 320 - size.h / 2, ...size, rotation: turnOf(shape, desks, front === "left" || front === "right") });
    }
    setDraft(dragged([added.current], desks, at.x - 450, at.y - 320, front));
    return true;
  };
  const dropNew = (isKept: boolean) => {
    if (isKept && draft) keepNew(draft.desks[0]);
    added.current = null;
    setDraft(null);
    setBusy(false);
  };

  const remove = async () => {
    const ids = new Set(picked);
    const all = desks.filter((d) => ids.has(d.id));
    if (all.length === 0) return;
    const what = all.length === 1 ? itemName(all[0]) : `${all.length} ${all.every((d) => SEAT_COUNTS[d.shape]) ? "desks" : "things"}`;
    const losing = wouldLoseSeats(seating, desks, ids, students);
    const elsewhere = sharing.map((c) => ({ name: c.info.name, count: wouldLoseSeats(c.seating, desks, ids, c.students).length })).filter((c) => c.count > 0);
    const count = losing.length + elsewhere.reduce((sum, c) => sum + c.count, 0);
    if (count) {
      const who = [...(losing.length ? [joinFew(losing.map(nameOf))] : []), ...elsewhere.map((c) => `${c.count} ${c.count === 1 ? "student" : "students"} of ${c.name}`)];
      const ok = await confirmDialog({
        title: `Delete ${what}?`,
        body: `${joinAnd(who)} ${count === 1 ? "sits" : "sit"} there. They'll have no seat until you give them one on the Seats page. Undo brings the ${all.length === 1 ? "desk" : "desks"} and their ${count === 1 ? "seat" : "seats"} back.`,
        confirmLabel: all.length === 1 ? "Delete desk" : "Delete desks",
        danger: true,
      });
      if (!ok) return;
    }
    changeRoom({ desks: useApp.getState().desks.filter((d) => !ids.has(d.id)) });
    setSeveral(false);
    pick(NONE);
    // The button that was pressed has gone; the keys still work.
    floor.current?.focus();
  };
  const clear = async () => {
    const ok = await confirmDialog({
      title: "Start again?",
      body: `Everything in this room is taken out${sharing.length ? `, for ${joinFew(sharing.map((c) => c.info.name))} too` : ""}, and you choose how the desks stand once more.${seated.length || sharing.some((c) => seatsInRoom(c.seating, desks).length) ? " Students have no seat until you give them one on the Seats page." : ""} Undo brings it all back.`,
      confirmLabel: "Start again",
      danger: true,
    });
    if (!ok) return;
    changeRoom({ desks: [], config: { ...useApp.getState().roomConfig, crop: null } });
    setFromEmpty(false);
    setRows(null);
    pickOnly([]);
  };

  const moving = movable(picked);
  const turn = () => {
    const to = turned(moving, front);
    if (to) change(to);
    else showToast("There isn't room to turn them all together");
  };
  const copy = () => {
    const by = copyShift(moving, desks, front);
    if (!by) return showToast("There's no free place for a copy. Move or delete something first");
    // A desk's name is its own; what a label says is said again.
    const copies = shifted(moving, by.dx, by.dy).map((d) => ({ ...d, id: newId("d"), number: 0, label: SEAT_COUNTS[d.shape] ? "" : d.label }));
    putIn(copies);
    pickOnly(copies);
  };
  const isOnWalls = moving.length > 0 && moving.every((d) => isFixture(d) && wallOf(d));
  const actions: DeskActions = {
    onTurn: isOnWalls ? null : turn,
    onCopy: copy,
    onDelete: () => void remove(),
    onResize: (dw, dh) => change([resized(pickedDesks[0], dw, dh, front)], `size:${pickedDesks[0].id}`),
    canResize: (dw, dh) => resized(pickedDesks[0], dw, dh, front) !== pickedDesks[0],
    onLineUp: (how) => {
      const to = linedUp(moving, how, front);
      if (to) change(to);
    },
    canLineUp: (how) => linedUp(moving, how, front) !== null,
    onColour: (colour) => change(pickedDesks.map((d) => ({ ...d, ...colour })), `colour:${Object.keys(colour)}:${[...picked]}`),
    onName: (id, label, isDone) => {
      setTyped(isDone ? null : { id, label });
      const desk = useApp.getState().desks.find((d) => d.id === id);
      if (isDone && desk && desk.label !== label.trim()) change([{ ...desk, label: label.trim() }]);
    },
  };

  const stop = () => {
    if (draft) return floor.current?.cancel();
    if (part) return setPart(null);
    if (rows) return setRows(null);
    setSeveral(false);
    pick(NONE);
  };
  const isArranging = !isStarting && !rows && !part;

  /** What a key does here, or null. */
  const keyAction = (e: KeyboardEvent): (() => void) | null => {
    const isCtrl = (e.ctrlKey || e.metaKey) && !e.altKey;
    const key = e.key.toLowerCase();
    if (isCtrl && key === "z") return e.shiftKey ? redoRoom : canUndo ? undoRoom : null;
    if (isCtrl && key === "y") return redoRoom;
    if (e.key === "Escape") return stop;
    if (!isArranging || e.altKey) return null;
    if (isCtrl && key === "a") return () => pick(new Set(desks.map((d) => d.id)));
    if (picked.size === 0 || draft) return null;
    if (isCtrl) return key === "d" ? copy : null;
    if (e.key === "Delete" || e.key === "Backspace") return () => void remove();
    if (key === "r") return isOnWalls ? null : turn;
    const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    return step ? () => change(nudged(moving, step[0], step[1], front), `move:${[...picked]}`) : null;
  };
  const latest = useRef(keyAction);
  latest.current = keyAction;
  useEffect(() => {
    if (!isActive) return;
    const onKey = (e: KeyboardEvent) => {
      const at = document.activeElement;
      const isHere = !at || at === document.body || page.current?.contains(at);
      if (e.defaultPrevented || e.isComposing || !isHere || isTyping(e.target) || overlayUp()) return;
      // Undo comes before the app's own (a message's Undo button); the rest after a menu that is open.
      const isFirst = (e.ctrlKey || e.metaKey) && /^[zy]$/i.test(e.key);
      if (isFirst !== (e.eventPhase === Event.CAPTURING_PHASE)) return;
      const run = latest.current(e);
      if (!run) return;
      e.preventDefault();
      run();
    };
    window.addEventListener("keydown", onKey, true);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey, true);
      window.removeEventListener("keydown", onKey);
    };
  }, [isActive]);

  const seats = seatCount(desks);
  const unseated = seated.length ? students.length - seated.length : 0;
  const tooMany = sharing.filter((c) => c.students.length > seats);
  const most = Math.max(...tooMany.map((c) => c.students.length));
  const others = tooMany.length ? { words: `${tooMany.length === 1 ? `${most - seats} ` : ""}too few for ${joinFew(tooMany.map((c) => c.info.name))}`, students: most } : null;
  const startPanel = isStarting && (
    <StartPanel
      arrangement={start}
      onArrange={setArrangement}
      front={front}
      students={students.length}
      onPut={() => putIn(arranged(start, front).map((p) => deskOf(p)))}
      onEmpty={() => setFromEmpty(true)}
    >
      <DrawnRooms choices={choices} onMore={() => setAsking("rooms")} />
    </StartPanel>
  );
  let side: ReactNode = null;
  if (part) {
    side = (
      <section className="room-side" aria-labelledby="room-part-title">
        <h2 id="room-part-title">What Seats and Lesson show</h2>
        <p>Drag the frame or its corners round the part you teach in. Those pages fill the screen with it.</p>
        <button
          className="primary"
          onClick={() => {
            changeRoom({ config: { ...config, crop: part } });
            setPart(null);
          }}
        >
          Show this part
        </button>
        <button onClick={() => setPart(null)}>Cancel</button>
      </section>
    );
  } else if (rows && more) {
    side = (
      <RowsPanel
        arrangement={more}
        onArrange={setRows}
        front={front}
        students={students.length}
        seats={seats}
        hasRoom={!!beside}
        onPut={() => {
          const all = beside!.map((p) => deskOf(p));
          putIn(all);
          setRows(null);
          pickOnly(all);
        }}
        onCancel={() => setRows(null)}
      />
    );
  } else if (!isStarting) {
    side = (
      <AddColumn
        onRows={() => {
          pickOnly([]);
          setRows(suggestedRows(desks, students.length, front));
        }}
        onAdd={add}
        onDrag={dragNew}
        onDrop={dropNew}
      />
    );
  }

  const barName = pickedDesks.length === 1 ? itemName(pickedDesks[0]) : `${pickedDesks.length} ${pickedDesks.every((d) => SEAT_COUNTS[d.shape]) ? "desks" : "things"}`;

  return (
    <>
      <div className="room-page" ref={page}>
        <div className={`room-grid ${isStarting ? "starting" : ""}`}>
          {startPanel}
          <div className="room-toolbar">
            <button className="room-icon" onClick={undoRoom} disabled={!canUndo} title="Undo (Ctrl+Z)" aria-label="Undo">
              <Icon name="undo" />
            </button>
            <button className="room-icon" onClick={redoRoom} disabled={!canRedo} title="Redo (Ctrl+Y)" aria-label="Redo">
              <Icon name="redo" />
            </button>
            {!isStarting && (
              <>
                <span className="room-toolbar-line" aria-hidden />
                <button
                  className={isSeveral ? "tonal" : ""}
                  aria-pressed={isSeveral}
                  aria-label="Select several"
                  title="Pick several desks to move, copy or line up together"
                  disabled={!isArranging || desks.length < 2}
                  onClick={() => {
                    if (isSeveral) pick(NONE);
                    setSeveral(!isSeveral);
                  }}
                >
                  <Icon name="arrow_selector_tool" size={20} />
                  <span className="room-words">Select several</span>
                </button>
                {isSeveral && pickedDesks.length === 0 && <span className="room-hint">Tap desks, or drag a box round them</span>}
              </>
            )}
            <span className="spacer" />
            {!isStarting && <SeatCount seats={seats} students={students.length} unseated={unseated} others={others} live />}
            <RoomOptions
              config={config}
              onChange={(to, key) => changeRoom({ config: { ...useApp.getState().roomConfig, ...to } }, key)}
              onPart={() => {
                pickOnly([]);
                setRows(null);
                setPart(config.crop ?? partRound(desks));
              }}
              onClear={desks.length ? () => void clear() : null}
            >
              {(close) => <RoomClasses hasChoices={choices.length > 0} close={close} onShare={() => setAsking("classes")} onChoose={() => setAsking("rooms")} />}
            </RoomOptions>
            {origin && (
              <button className="primary" onClick={origin.go}>
                Done
              </button>
            )}
          </div>
          {side}
          <RoomFloor
            ref={floor}
            desks={shown}
            preview={preview}
            config={config}
            isActive={isActive}
            isLocked={!isArranging}
            picked={isArranging ? inHand : NONE}
            isSeveral={isSeveral}
            moving={movable}
            guides={draft?.guides ?? []}
            seatContent={(deskId, seatIndex) => {
              const name = seatNames.get(`${deskId}|${seatIndex}`);
              return { label: name ?? "", occupied: !!name };
            }}
            nameOf={(d) => {
              const there = seated.filter((s) => s.deskId === d.id).map((s) => nameOf(byId.get(s.studentId)!));
              return `${itemName(d)}${there.length ? `: ${there.join(", ")}` : ""}`;
            }}
            onPick={pick}
            onDraft={setDraft}
            onDrop={() => {
              if (draft) change(draft.desks);
              setDraft(null);
            }}
            onBusy={setBusy}
            under={config.crop && !part && <PartOutline part={config.crop} />}
            over={part && <PartFrame part={part} onChange={setPart} />}
          >
            {isArranging && !isBusy && pickedDesks.length > 0 && (
              <DeskBar picked={pickedDesks} name={barName} menu={menu} onMenu={setMenu} actions={actions} isDocked={isSeveral} front={front} />
            )}
          </RoomFloor>
        </div>
      </div>
      {asking === "classes" && rooms && <ClassesDialog rooms={rooms} onClose={() => setAsking(null)} />}
      {asking === "rooms" && <RoomsDialog choices={choices} onClose={() => setAsking(null)} />}
    </>
  );
}
