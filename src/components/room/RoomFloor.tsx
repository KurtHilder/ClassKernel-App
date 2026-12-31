import { ReactNode, SVGAttributes, forwardRef, useImperativeHandle, useRef, useState } from "react";
import { useCanvasZoom } from "../../hooks/useCanvasZoom";
import { ROOM_H, ROOM_W, ViewBox, boxRound, seenBox } from "../../lib/room";
import { Guide, dragged, overlaps } from "../../lib/roomGeometry";
import { Desk, RoomConfig } from "../../lib/types";
import Icon from "../Icon";
import RoomCanvas, { SeatContent } from "../RoomCanvas";

/** How far a press moves before it's a drag: a finger is never as still as a mouse. */
export const slopFor = (pointerType: string) => (pointerType === "touch" ? 10 : pointerType === "pen" ? 6 : 4);

type Point = { x: number; y: number };

/** Where a point on the screen is in the room. */
export function roomPoint(svg: SVGSVGElement, clientX: number, clientY: number): Point {
  const r = svg.getBoundingClientRect();
  return { x: ((clientX - r.left) / r.width) * ROOM_W, y: ((clientY - r.top) / r.height) * ROOM_H };
}

const boxTo = (a: Point, b: Point): ViewBox => ({ x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(a.x - b.x), h: Math.abs(a.y - b.y) });

/** Desks on the move: where they are now, before they're let go. */
export interface Draft {
  desks: Desk[];
  guides: Guide[];
}

type Press = { id: number; x: number; y: number; slop: number; from: Point; isMoving: boolean } & (
  | { kind: "desk"; pressed: string; isAdding: boolean; start: Desk[] }
  | { kind: "box"; isAdding: boolean }
);

export interface FloorHandle {
  /** Where a point on the screen is in the room, or null outside the room's view. */
  pointAt: (clientX: number, clientY: number) => Point | null;
  /** The part of the room that's on the screen. */
  visibleBox: () => ViewBox | null;
  /** Keys go to the room again (after the button that was pressed has gone). */
  focus: () => void;
  /** What is being dragged goes back. */
  cancel: () => void;
}

interface Props {
  /** Everything in the room, with the desks on the move where they are now. */
  desks: Desk[];
  /** Desks that would go in, dashed. */
  preview: Desk[];
  config: RoomConfig;
  isActive: boolean;
  /** Nothing can be picked or moved just now (a new room's preview is shown, or the part to show is chosen). */
  isLocked: boolean;
  picked: ReadonlySet<string>;
  /** Several can be picked, one after the other. */
  isSeveral: boolean;
  /** Which of the picked desks move when one of them is dragged. */
  moving: (picked: ReadonlySet<string>) => Desk[];
  guides: Guide[];
  seatContent: (deskId: string, seatIndex: number) => SeatContent;
  nameOf: (desk: Desk) => string;
  onPick: (ids: ReadonlySet<string>) => void;
  onDraft: (draft: Draft | null) => void;
  onDrop: () => void;
  /** A desk is being pressed or dragged, so nothing should be in its way. */
  onBusy: (isBusy: boolean) => void;
  /** Drawn in the room, under the desks and over them. */
  under?: ReactNode;
  over?: ReactNode;
  /** Beside the room, inside its frame. */
  children?: ReactNode;
}

/**
 * The room itself, in a view that scrolls and zooms on its own. A tap picks a
 * desk, a drag moves what is picked, and a drag over the floor scrolls, or
 * draws a box round several desks where there is nothing to scroll.
 */
const RoomFloor = forwardRef<FloorHandle, Props>(function RoomFloor(
  { desks, preview, config, isActive, isLocked, picked, isSeveral, moving, guides, seatContent, nameOf, onPick, onDraft, onDrop, onBusy, under, over, children },
  handle,
) {
  const press = useRef<Press | null>(null);
  const [box, setBox] = useState<ViewBox | null>(null);
  const front = config.frontEdge;

  const letGo = () => {
    if (!press.current) return;
    press.current = null;
    setBox(null);
    onDraft(null);
    onBusy(false);
  };

  const view = useCanvasZoom({
    roomW: ROOM_W,
    roomH: ROOM_H,
    isActive,
    itemSelector: isLocked ? ".part-frame" : ".desk",
    // Where all of the room is on the screen there's nothing to scroll: a drag picks desks.
    takesFloor: (e) => !isLocked && (isSeveral || e.shiftKey || !view.canScroll()),
    onGestureStart: letGo,
    onFloorTap: () => onPick(new Set()),
  });
  const viewport = view.viewportProps.ref;
  const svg = () => viewport.current?.querySelector<SVGSVGElement>("svg.room-canvas") ?? null;

  useImperativeHandle(handle, () => ({
    pointAt: (clientX, clientY) => {
      const r = viewport.current?.getBoundingClientRect();
      const room = svg();
      if (!r || !room || clientX < r.left || clientX > r.right || clientY < r.top || clientY > r.bottom) return null;
      return roomPoint(room, clientX, clientY);
    },
    visibleBox: view.visibleBox,
    focus: () => viewport.current?.focus(),
    cancel: letGo,
  }));

  const toggled = (id: string) => {
    const next = new Set(picked);
    if (!next.delete(id)) next.add(id);
    return next;
  };

  const startPress = (e: React.PointerEvent) => {
    const room = svg();
    if (isLocked || e.button !== 0 || !room || press.current) return;
    const onDesk = (e.target as Element).closest<SVGGElement>(".desk")?.dataset.desk;
    const isAdding = isSeveral || e.shiftKey || e.ctrlKey || e.metaKey;
    // The view scrolls with this one (see takesFloor).
    if (!onDesk && !isSeveral && !e.shiftKey && view.canScroll()) return;
    const common = { id: e.pointerId, x: e.clientX, y: e.clientY, slop: slopFor(e.pointerType), from: roomPoint(room, e.clientX, e.clientY), isMoving: false, isAdding };
    press.current = onDesk ? { ...common, kind: "desk", pressed: onDesk, start: [] } : { ...common, kind: "box" };
    // The view keeps getting the moves, however fast they leave the desk.
    viewport.current?.setPointerCapture(e.pointerId);
    onBusy(true);
  };

  const movePress = (e: React.PointerEvent) => {
    const p = press.current;
    const room = svg();
    if (!p || !room || e.pointerId !== p.id) return;
    if (!p.isMoving) {
      if (Math.hypot(e.clientX - p.x, e.clientY - p.y) < p.slop) return;
      p.isMoving = true;
      if (p.kind === "desk") {
        // One that isn't picked is picked first, on its own.
        const now = picked.has(p.pressed) ? picked : new Set([p.pressed]);
        if (now !== picked) onPick(now);
        p.start = moving(now);
      }
    }
    const at = roomPoint(room, e.clientX, e.clientY);
    if (p.kind === "box") return setBox(boxTo(p.from, at));
    const ids = new Set(p.start.map((d) => d.id));
    onDraft(dragged(p.start, desks.filter((d) => !ids.has(d.id)), at.x - p.from.x, at.y - p.from.y, front));
  };

  const endPress = (e: React.PointerEvent) => {
    const p = press.current;
    if (!p || e.pointerId !== p.id) return;
    if (e.type === "pointercancel") return letGo();
    // Where it ends counts too, also when it came with the last move.
    movePress(e);
    press.current = null;
    onBusy(false);
    if (p.kind === "desk") {
      if (p.isMoving) onDrop();
      else onPick(p.isAdding ? toggled(p.pressed) : new Set([p.pressed]));
      return;
    }
    setBox(null);
    if (!p.isMoving) {
      // A stray tap doesn't lose what was picked one by one.
      if (!p.isAdding) onPick(new Set());
      return;
    }
    const room = svg();
    if (!room) return;
    const drawn = boxTo(p.from, roomPoint(room, e.clientX, e.clientY));
    const inside = desks.filter((d) => overlaps(seenBox(d), drawn)).map((d) => d.id);
    onPick(new Set(p.isAdding ? [...picked, ...inside] : inside));
  };

  const { onPointerMove, onPointerUp, onPointerCancel, ...viewportProps } = view.viewportProps;
  const both = (first: (e: React.PointerEvent<HTMLDivElement>) => void, second: (e: React.PointerEvent<HTMLDivElement>) => void) => (e: React.PointerEvent<HTMLDivElement>) => {
    first(e);
    second(e);
  };
  const several = desks.filter((d) => picked.has(d.id));
  const round = several.length > 1 ? boxRound(several.map(seenBox)) : null;

  /** A desk is a button: it's picked with a tap or a key, and Tab goes on from it to what can be done with it. */
  const deskProps = (d: Desk): SVGAttributes<SVGGElement> => {
    if (preview.includes(d)) return { className: "desk preview" };
    if (isLocked) return {};
    const pick = (isAdding: boolean) => onPick(isAdding ? toggled(d.id) : new Set([d.id]));
    return {
      role: "button",
      tabIndex: 0,
      "aria-pressed": picked.has(d.id),
      "aria-label": nameOf(d),
      onKeyDown: (e) => {
        if (e.key === "Tab" && !e.shiftKey && picked.has(d.id)) {
          const bar = viewport.current?.parentElement?.querySelector<HTMLElement>(".desk-bar button");
          if (!bar) return;
          e.preventDefault();
          bar.focus();
          return;
        }
        // (Space is the hand tool's, unless the desk was reached with the keyboard.)
        if (e.key !== "Enter" && !(e.key === " " && e.currentTarget.matches(":focus-visible"))) return;
        e.preventDefault();
        pick(isSeveral || e.shiftKey || e.ctrlKey);
      },
      // A screen reader presses it without a pointer.
      onClick: (e) => {
        if (e.detail === 0) pick(isSeveral);
      },
    };
  };

  return (
    <div className="room-frame">
      <div
        {...viewportProps}
        tabIndex={0}
        role="group"
        aria-label="The room: Tab goes from desk to desk, the arrow keys move what is picked"
        onPointerDown={startPress}
        onPointerMove={both(onPointerMove, movePress)}
        onPointerUp={both(onPointerUp, endPress)}
        onPointerCancel={both(onPointerCancel, endPress)}
      >
        <div className="layout-stage">
          <RoomCanvas
            desks={preview.length ? [...desks, ...preview] : desks}
            editable
            zoom={view.zoom}
            selected={picked}
            frontEdge={front}
            seatFontScale={config.seatFontScale}
            deskFontScale={config.deskFontScale}
            labelFontScale={config.labelFontScale}
            seatContent={seatContent}
            deskProps={deskProps}
            under={under}
          >
            {round && <rect className="picked-box" x={round.x - 10} y={round.y - 10} width={round.w + 20} height={round.h + 20} rx={10} />}
            <Guides guides={guides} />
            {box && <rect className="pick-box" x={box.x} y={box.y} width={box.w} height={box.h} rx={4} />}
            {over}
          </RoomCanvas>
        </div>
      </div>
      {children}
      <div className="zoom-controls" role="group" aria-label="Zoom">
        <button onClick={view.zoomIn} disabled={!view.canZoomIn} title="Zoom in (Ctrl +)" aria-label="Zoom in">
          <Icon name="add" size={20} />
        </button>
        <button onClick={view.zoomOut} disabled={!view.canZoomOut} title="Zoom out (Ctrl −)" aria-label="Zoom out">
          <Icon name="remove" size={20} />
        </button>
        <button onClick={view.fitRoom} aria-pressed={view.isFit} title="Show the whole room (Ctrl 0)">
          Fit
        </button>
      </div>
    </div>
  );
});
export default RoomFloor;

/** What a desk on the move lines up with, and the gaps that are the same. */
function Guides({ guides }: { guides: Guide[] }) {
  return (
    <g className="room-guides">
      {guides.map(({ kind, x1, y1, x2, y2 }, i) => {
        if (kind === "line") return <line key={i} className="guide-line" x1={x1} y1={y1} x2={x2} y2={y2} />;
        const isAcross = y1 === y2;
        const [dx, dy] = isAcross ? [0, 6] : [6, 0];
        const hasRoom = isAcross ? x2 - x1 >= 60 : y2 - y1 >= 18;
        return (
          <g key={i}>
            <path className="guide-gap" d={`M${x1 - dx} ${y1 - dy}L${x1 + dx} ${y1 + dy}M${x2 - dx} ${y2 - dy}L${x2 + dx} ${y2 + dy}M${x1} ${y1}L${x2} ${y2}`} />
            {hasRoom && (
              <text className="guide-words" x={isAcross ? (x1 + x2) / 2 : x1 + 10} y={isAcross ? y1 - 12 : (y1 + y2) / 2} textAnchor={isAcross ? "middle" : "start"}>
                same gap
              </text>
            )}
          </g>
        );
      })}
    </g>
  );
}
