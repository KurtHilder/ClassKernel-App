import { ROOM_H, ROOM_W, seenBox } from "../../lib/room";
import { ArrangementKind } from "../../lib/roomArrangements";
import { Desk, DeskShape } from "../../lib/types";

// Small pictures for the room page's buttons, in the colours of the room itself.

const desk = (x: number, y: number, width: number, height: number, rx = 3) => (
  <rect key={`${x}|${y}`} className="pic-desk" x={x} y={y} width={width} height={height} rx={rx} />
);
const seat = (x: number, y: number, width: number, height: number) => (
  <rect key={`${x}|${y}`} className="pic-seat" x={x} y={y} width={width} height={height} rx={3} />
);
/** Every place in a block of rows and columns. */
const block = <T,>(rows: number, cols: number, at: (col: number, row: number) => T): T[] =>
  Array.from({ length: rows * cols }, (_, i) => at(i % cols, Math.floor(i / cols)));

const ITEMS: Record<DeskShape, React.ReactNode> = {
  single: [desk(12, 6, 20, 17), seat(15, 9, 14, 11)],
  double: [desk(3, 6, 38, 17), seat(6, 9, 14.5, 11), seat(23.5, 9, 14.5, 11)],
  group4: [desk(6, 1.5, 32, 27), ...block(2, 2, (c, r) => seat(8.5 + c * 14, 4 + r * 12, 13, 10))],
  group6: [desk(1.5, 1.5, 41, 27), ...block(2, 3, (c, r) => seat(4 + c * 12.5, 4 + r * 12, 11, 10))],
  teacher: <rect className="desk-body teacher" x={5} y={7} width={34} height={16} rx={3} />,
  door: <path className="pic-door" d="M12 26V5h1.5M12 26h20M13 5.5A20 20 0 0 1 32 25" />,
  window: (
    <>
      <rect className="desk-body window" x={4} y={11} width={36} height={8} rx={2} />
      <path className="pic-pane" d="M22 11v8" />
    </>
  ),
  label: (
    <>
      <rect className="desk-body label-block" x={4} y={7} width={36} height={16} rx={3} />
      <path className="pic-words" d="M12 15h20" />
    </>
  ),
};

/** One thing to put in the room. */
export function ItemPicture({ shape }: { shape: DeskShape }) {
  return (
    <svg className="item-picture" viewBox="0 0 44 30" aria-hidden focusable="false">
      {ITEMS[shape]}
    </svg>
  );
}

export function RowsPicture() {
  return (
    <svg className="item-picture rows" viewBox="0 0 46 44" aria-hidden focusable="false">
      {block(3, 2, (c, r) => desk(2 + c * 23, 3 + r * 14, 19, 10, 2))}
    </svg>
  );
}

const WAYS: Record<ArrangementKind, React.ReactNode> = {
  rows: block(3, 3, (c, r) => desk(8 + c * 31, 5 + r * 15, 26, 10, 2.5)),
  groups: block(2, 3, (c, r) => desk(11 + c * 29, 4 + r * 24, 22, 19)),
  horseshoe: [
    ...block(3, 2, (c, r) => desk(14 + c * 67, 3 + r * 13, 9, 11, 2.5)),
    ...block(1, 4, (c) => desk(26 + c * 13.5, 41, 11.5, 9, 2.5)),
  ],
  test: block(3, 5, (c, r) => desk(9 + c * 18.5, 5 + r * 15, 11, 10, 2.5)),
};

/** A way to arrange the whole room. */
export function ArrangementPicture({ kind }: { kind: ArrangementKind }) {
  return (
    <svg className="way-picture" viewBox="0 0 104 52" aria-hidden focusable="false">
      {WAYS[kind]}
    </svg>
  );
}

/** A room that's been drawn, small: enough to know it by. */
export function RoomPicture({ desks }: { desks: Desk[] }) {
  return (
    <svg className="room-picture" viewBox={`-8 -8 ${ROOM_W + 16} ${ROOM_H + 16}`} aria-hidden focusable="false">
      <rect className="room-walls" width={ROOM_W} height={ROOM_H} rx={30} />
      {desks.map((d) => {
        const { x, y, w, h } = seenBox(d);
        return <rect key={d.id} className="pic-desk" x={x} y={y} width={w} height={h} rx={8} />;
      })}
    </svg>
  );
}

/** Things lined up against an edge (Material has no icon for it in the app's set). */
export function LineUpIcon({ size = 22 }: { size?: number }) {
  return (
    <svg className="icon" width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden focusable="false">
      <path d="M3 3h1.6v18H3zM7 6h13v4H7zM7 14h8v4H7z" />
    </svg>
  );
}
