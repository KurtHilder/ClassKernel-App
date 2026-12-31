import { useRef } from "react";
import { GRID, ROOM_H, ROOM_W, ViewBox, boxRound, seenBox } from "../../lib/room";
import { Desk } from "../../lib/types";
import { roomPoint } from "./RoomFloor";

/** The smallest part worth showing. */
const LEAST = { w: 220, h: 160 };

type Side = -1 | 0 | 1;
/** What moves with a drag: the side of the frame it holds, across and down (0, 0: all of it). */
interface Hold {
  x: Side;
  y: Side;
}
const CORNERS: Array<Hold & { name: string; cursor: string }> = [
  { x: -1, y: -1, name: "Top left corner", cursor: "nwse-resize" },
  { x: 1, y: -1, name: "Top right corner", cursor: "nesw-resize" },
  { x: 1, y: 1, name: "Bottom right corner", cursor: "nwse-resize" },
  { x: -1, y: 1, name: "Bottom left corner", cursor: "nesw-resize" },
];
const KEYS: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

/** The part to start from: all that is in the room, and a little round it. */
export function partRound(desks: Desk[]): ViewBox {
  const box = boxRound(desks.map(seenBox)) ?? { x: 100, y: 60, w: 700, h: 520 };
  const x = Math.max(0, box.x - 2 * GRID);
  const y = Math.max(0, box.y - 2 * GRID);
  return within({ x, y, w: Math.min(ROOM_W, box.x + box.w + 2 * GRID) - x, h: Math.min(ROOM_H, box.y + box.h + 2 * GRID) - y });
}

const between = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const onto = (v: number) => Math.round(v / GRID) * GRID;

/** Big enough, and inside the room. */
function within({ x, y, w, h }: ViewBox): ViewBox {
  const size = { w: between(onto(w), LEAST.w, ROOM_W), h: between(onto(h), LEAST.h, ROOM_H) };
  return { x: between(onto(x), 0, ROOM_W - size.w), y: between(onto(y), 0, ROOM_H - size.h), ...size };
}

/** One side of it moved: the other stays where it is. */
function sideTo(at: number, size: number, side: Side, by: number, least: number, most: number): [number, number] {
  if (side === 0) return [between(onto(at + by), 0, most - size), size];
  if (side === 1) return [at, between(onto(at + size + by), at + least, most) - at];
  const to = between(onto(at + by), 0, at + size - least);
  return [to, at + size - to];
}

function pulled(part: ViewBox, hold: Hold, dx: number, dy: number): ViewBox {
  const [x, w] = sideTo(part.x, part.w, hold.x, dx, LEAST.w, ROOM_W);
  const [y, h] = sideTo(part.y, part.h, hold.y, dy, LEAST.h, ROOM_H);
  return { x, y, w, h };
}

/** The part of the room that Seats and Lesson show, being chosen: a frame to drag, with a handle at each corner. */
export default function PartFrame({ part, onChange }: { part: ViewBox; onChange: (part: ViewBox) => void }) {
  const press = useRef<{ id: number; from: { x: number; y: number }; start: ViewBox; hold: Hold } | null>(null);
  const { x, y, w, h } = part;

  const props = (hold: Hold, name: string) => ({
    tabIndex: 0,
    role: "button",
    "aria-label": `${name}: the arrow keys move it`,
    onPointerDown: (e: React.PointerEvent<SVGElement>) => {
      const room = e.currentTarget.closest<SVGSVGElement>("svg.room-canvas");
      if (e.button !== 0 || !room || press.current) return;
      press.current = { id: e.pointerId, from: roomPoint(room, e.clientX, e.clientY), start: part, hold };
      e.currentTarget.setPointerCapture(e.pointerId);
    },
    onPointerMove: (e: React.PointerEvent<SVGElement>) => {
      const p = press.current;
      const room = e.currentTarget.closest<SVGSVGElement>("svg.room-canvas");
      if (!p || !room || e.pointerId !== p.id) return;
      const at = roomPoint(room, e.clientX, e.clientY);
      onChange(pulled(p.start, p.hold, at.x - p.from.x, at.y - p.from.y));
    },
    onPointerUp: () => (press.current = null),
    // A second finger is zooming the room: the frame goes back.
    onLostPointerCapture: () => {
      if (press.current) onChange(press.current.start);
      press.current = null;
    },
    onKeyDown: (e: React.KeyboardEvent) => {
      const by = KEYS[e.key];
      if (!by || e.ctrlKey || e.altKey || e.metaKey) return;
      e.preventDefault();
      onChange(pulled(part, hold, by[0] * GRID, by[1] * GRID));
    },
  });

  return (
    <g className="part-frame">
      <path className="part-outside" fillRule="evenodd" d={`M0 0H${ROOM_W}V${ROOM_H}H0zM${x} ${y}h${w}v${h}h${-w}z`} />
      <rect className="part-edge" x={x} y={y} width={w} height={h} {...props({ x: 0, y: 0 }, "The part that is shown")} />
      {CORNERS.map(({ name, cursor, ...hold }) => {
        const at = { cx: hold.x < 0 ? x : x + w, cy: hold.y < 0 ? y : y + h };
        return (
          <g key={name} className="part-corner" style={{ cursor }} {...props(hold, name)}>
            <circle {...at} r={24} fill="transparent" />
            <circle className="part-grip" {...at} r={9} />
          </g>
        );
      })}
    </g>
  );
}

/** Where that part is, while the desks are being arranged. */
export function PartOutline({ part: { x, y, w, h } }: { part: ViewBox }) {
  return (
    <g className="part-outline">
      <rect x={x + 1} y={y + 1} width={w - 2} height={h - 2} rx={4} />
      <text x={x + 8} y={y + h - 10}>
        Seats and Lesson show this part
      </text>
    </g>
  );
}
