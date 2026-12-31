import { ReactNode, SVGAttributes, useId } from "react";
import { Desk, DeskShape, FrontEdge, SEAT_COUNTS } from "../lib/types";
import { seatSlots, SeatSlot } from "../lib/seating";
import { GRID, ROOM_H, ROOM_W, ViewBox, seenBox } from "../lib/room";
import { isFixture, wallOf } from "../lib/roomGeometry";
import { itemName } from "../lib/tables";
import { IconGlyph, IconName } from "./Icon";

export interface SeatContent {
  label: string; // short name to show on the seat (fallback when no name parts)
  firstName?: string; // first name shown on the top line
  lastName?: string; // surname shown smaller on the line below
  /** A small marker in the seat's corner: an icon (outside, absent) or a letter (L late, E excused). */
  badge?: SeatBadge;
  occupied: boolean;
  points?: number | null; // running behaviour points (lesson view)
  highlight?: boolean;
  /** Picked in batch entry: drawn solid with a tick, unmistakable from the rest. */
  selected?: boolean;
}

export interface SeatBadge {
  icon?: IconName;
  text?: string;
  /** Colour: out at the bathroom, absent, late or excused. */
  tone: "out" | "absent" | "late" | "excused";
  /** Said aloud and shown on hover, since the badge is only a mark. */
  label: string;
}

interface Props {
  desks: Desk[];
  /** On the room page: the walls and the floor's dots are drawn, and the seats are plain. */
  editable?: boolean;
  /** The desks picked on the room page. */
  selected?: ReadonlySet<string>;
  /** What the room page adds to a desk: a way to pick it, and to move it. */
  deskProps?: (desk: Desk) => SVGAttributes<SVGGElement>;
  frontEdge?: FrontEdge;
  /** Font size multipliers (1 = default) for names, desk labels and label boxes. */
  seatFontScale?: number;
  deskFontScale?: number;
  labelFontScale?: number;
  /** Show only this region of the room, scaled up to the container width. */
  crop?: ViewBox | null;
  /**
   * Fill the containing box (teaching mode), drawing the room as large as it
   * fits without distortion, instead of sizing to the container's width.
   */
  fill?: boolean;
  /** The room page's zoom (1 = one room unit per pixel); ignored when cropped. */
  zoom?: number;
  seatContent?: (deskId: string, seatIndex: number) => SeatContent;
  /** x/y are pixel coordinates relative to the .canvas-wrap element (popover anchoring). */
  onSeatClick?: (deskId: string, seatIndex: number, x: number, y: number) => void;
  /** Drawn under the desks and over them. */
  under?: ReactNode;
  children?: ReactNode;
}

/** The whiteboard: a bar along the front wall that says so. */
const BOARD = { length: 300, depth: 18 };

/** Anchored to the visible region so it stays on screen when only part of the room is shown. */
function Whiteboard({ edge, view }: { edge: FrontEdge; view: ViewBox }) {
  const isAcross = edge === "top" || edge === "bottom";
  const length = Math.min(BOARD.length, (isAcross ? view.w : view.h) - 8);
  const x = isAcross ? view.x + view.w / 2 : edge === "left" ? view.x + BOARD.depth / 2 : view.x + view.w - BOARD.depth / 2;
  const y = !isAcross ? view.y + view.h / 2 : edge === "top" ? view.y + BOARD.depth / 2 : view.y + view.h - BOARD.depth / 2;
  return (
    <g className="whiteboard" transform={`translate(${x} ${y})${isAcross ? "" : ` rotate(${edge === "left" ? -90 : 90})`}`}>
      <rect x={-length / 2} y={-BOARD.depth / 2} width={length} height={BOARD.depth} rx={4} />
      <text className="front-marker" dominantBaseline="central">
        Whiteboard · front of the room
      </text>
    </g>
  );
}

/** The walls, and a dot on the floor at every square. */
function Floor() {
  const dots = `dots-${useId()}`;
  return (
    <g className="room-floor">
      <defs>
        <pattern id={dots} width={GRID} height={GRID} patternUnits="userSpaceOnUse">
          <circle className="room-dot" cx={GRID / 2} cy={GRID / 2} r={0.9} />
        </pattern>
      </defs>
      <rect className="room-walls" x={1.5} y={1.5} width={ROOM_W - 3} height={ROOM_H - 3} rx={6} />
      <rect x={8} y={8} width={ROOM_W - 16} height={ROOM_H - 16} fill={`url(#${dots})`} />
    </g>
  );
}

export default function RoomCanvas({
  desks,
  editable = false,
  selected,
  deskProps,
  frontEdge = "top",
  seatFontScale = 1,
  deskFontScale = 1,
  labelFontScale = 1,
  crop,
  fill = false,
  zoom = 1,
  seatContent,
  onSeatClick,
  under,
  children,
}: Props) {
  const view = crop ?? { x: 0, y: 0, w: ROOM_W, h: ROOM_H };
  const scaled = !!crop;
  const filling = scaled && fill;
  return (
    <div className={`canvas-wrap ${filling ? "fill" : ""}`}>
      <svg
        className={`room-canvas ${editable ? "editable" : ""}`}
        viewBox={`${view.x} ${view.y} ${view.w} ${view.h}`}
        {...(scaled
          ? { style: filling ? { width: "100%", height: "100%" } : { width: "100%", height: "auto", aspectRatio: `${view.w} / ${view.h}` } }
          : { width: ROOM_W * zoom, height: ROOM_H * zoom })}
      >
        {editable && <Floor />}
        {under}
        <Whiteboard edge={frontEdge} view={view} />
        {desks.map((d) => (
          <DeskShapeView
            key={d.id}
            desk={d}
            isSelected={selected?.has(d.id) ?? false}
            isPlain={editable}
            seatFontScale={seatFontScale}
            seatContent={seatContent}
            onSeatClick={onSeatClick}
            {...deskProps?.(d)}
          />
        ))}
        {/* After all the desks, so that no seat covers a name. */}
        {desks.map((d) => (
          <DeskName key={d.id} desk={d} fontScale={d.shape === "label" ? labelFontScale : deskFontScale} />
        ))}
        {children}
      </svg>
    </div>
  );
}

const BODY_CLASS: Partial<Record<DeskShape, string>> = { teacher: "teacher", door: "door", window: "window", label: "label-block" };

function DeskShapeView({
  desk,
  isSelected,
  isPlain,
  seatFontScale,
  seatContent,
  onSeatClick,
  ...rest
}: {
  desk: Desk;
  isSelected: boolean;
  isPlain: boolean;
  seatFontScale: number;
  seatContent?: (deskId: string, seatIndex: number) => SeatContent;
  onSeatClick?: (deskId: string, seatIndex: number, x: number, y: number) => void;
} & SVGAttributes<SVGGElement>) {
  const box = seenBox(desk);
  return (
    <g className={`desk ${isSelected ? "selected" : ""}`} data-desk={desk.id} {...rest}>
      {/* A door is thin: this much round it answers a finger too. */}
      {isPlain && isFixture(desk) && <rect x={box.x - 14} y={box.y - 14} width={box.w + 28} height={box.h + 28} fill="transparent" />}
      <rect
        className={`desk-body ${BODY_CLASS[desk.shape] ?? ""}`}
        x={desk.x}
        y={desk.y}
        width={desk.w}
        height={desk.h}
        rx={6}
        transform={desk.rotation ? `rotate(${desk.rotation} ${desk.x + desk.w / 2} ${desk.y + desk.h / 2})` : undefined}
        style={desk.color ? { fill: desk.color } : undefined}
      />
      {seatSlots(desk).map((slot) => (
        <SeatView
          key={slot.seatIndex}
          slot={slot}
          rotation={desk.rotation}
          isPlain={isPlain}
          content={seatContent?.(desk.id, slot.seatIndex)}
          fontScale={seatFontScale}
          onSeatClick={onSeatClick ? (x, y) => onSeatClick(desk.id, slot.seatIndex, x, y) : undefined}
        />
      ))}
    </g>
  );
}

/** About how wide a letter is, for its size: enough to tell whether a name fits. */
const LETTER = 0.56;

/**
 * An item's name, always the right way up: across the front edge of a desk
 * with seats, in the middle of one without, and beside a door or a window.
 */
function DeskName({ desk, fontScale }: { desk: Desk; fontScale: number }) {
  const hasSeats = SEAT_COUNTS[desk.shape] > 0;
  // A desk with seats that has only its number is told by who sits there.
  if (hasSeats && !desk.label.trim()) return null;
  const name = itemName(desk);
  const box = seenBox(desk);
  const middle = { x: box.x + box.w / 2, y: box.y + box.h / 2 };
  const text = (className: string, size: number, at: { x: number; y: number; turn?: number }, halo?: string) => (
    <text
      className={className}
      x={at.x}
      y={at.y}
      transform={at.turn ? `rotate(${at.turn} ${at.x} ${at.y})` : undefined}
      dominantBaseline="central"
      style={{ fontSize: size, fill: desk.textColor || (desk.color && !isFixture(desk) ? "var(--on-tint)" : undefined), stroke: halo }}
    >
      {name}
    </text>
  );
  if (isFixture(desk)) {
    const size = 13 * fontScale;
    const off = 4 + size * 0.6;
    const wall = wallOf(desk);
    if (wall === "bottom") return text("desk-label beside", size, { x: middle.x, y: box.y - off });
    if (wall === "right") return text("desk-label beside", size, { x: box.x - off, y: middle.y, turn: 90 });
    if (box.h > box.w) return text("desk-label beside", size, { x: box.x + box.w + off, y: middle.y, turn: -90 });
    return text("desk-label beside", size, { x: middle.x, y: box.y + box.h + off });
  }
  if (hasSeats) return text("desk-label", 12 * fontScale, { x: middle.x, y: box.y }, desk.color || undefined);
  // In the middle, and along an upright one if it's too long to go across it.
  const size = 14 * fontScale;
  const isLong = box.h > box.w && name.length * size * LETTER > box.w - 8;
  return text(desk.shape === "label" ? "label-block-text" : "desk-label inside", size, { ...middle, turn: isLong ? -90 : 0 });
}

/** A single seat drawn as a rounded square filling its cell, with a two-line name. */
function SeatView({
  slot,
  rotation,
  isPlain,
  content,
  fontScale,
  onSeatClick,
}: {
  slot: SeatSlot;
  rotation: number;
  /** On the room page, where the desks are what matters: only the name, small enough to fit. */
  isPlain: boolean;
  content?: SeatContent;
  fontScale: number;
  onSeatClick?: (x: number, y: number) => void;
}) {
  // Rounded square that takes up (almost) the whole seat cell.
  const inset = 5;
  const rw = Math.max(20, slot.w - inset * 2);
  const rh = Math.max(20, slot.h - inset * 2);
  const rx = Math.min(14, Math.min(rw, rh) / 3);
  // As it is seen, on a desk that's turned.
  const [seenW, seenH] = rotation % 180 === 0 ? [rw, rh] : [rh, rw];

  const hasPoints = content?.points !== undefined && content?.points !== null;
  const first = content?.firstName ?? content?.label ?? "";
  const last = content?.lastName ?? "";

  // Stack the text lines and centre the block vertically in the seat.
  const lines: Array<{ text: string; size: number; className: string }> = [];
  if (content?.occupied && isPlain) {
    const size = 14 * fontScale;
    lines.push({ text: first, size: Math.max(9, Math.min(size, (seenW - 6) / (first.length * LETTER))), className: "seat-name" });
  } else if (content?.occupied) {
    if (first) lines.push({ text: first, size: 13 * fontScale, className: "seat-name" });
    if (last) lines.push({ text: last, size: 10 * fontScale, className: "seat-surname" });
    if (hasPoints) {
      const pts = content.points as number;
      lines.push({
        text: pts > 0 ? `+${pts}` : `${pts}`,
        size: 11 * fontScale,
        className: `seat-points ${pts > 0 ? "pos" : pts < 0 ? "neg" : "zero"}`,
      });
    }
  }
  const lineHeights = lines.map((l) => l.size * 1.18);
  const totalH = lineHeights.reduce((a, b) => a + b, 0);
  let cursor = slot.y - totalH / 2;

  // Report a position relative to the canvas wrapper so popovers anchor
  // correctly even when the view is crop-scaled. Divide out the app zoom
  // (rect is in zoomed pixels, CSS left/top are not).
  const report = (target: Element, clientX: number, clientY: number) => {
    const wrap = target.closest(".canvas-wrap");
    const rect = wrap?.getBoundingClientRect();
    const zoom = wrap instanceof HTMLElement && wrap.offsetWidth > 0 && rect ? rect.width / wrap.offsetWidth : 1;
    onSeatClick?.(rect ? (clientX - rect.left) / zoom : slot.x, rect ? (clientY - rect.top) / zoom : slot.y);
  };
  const name = content?.occupied ? [content.firstName ?? content.label, content.lastName].filter(Boolean).join(" ") : "Empty seat";

  return (
    <g
      onClick={(e) => {
        e.stopPropagation();
        report(e.target as Element, e.clientX, e.clientY);
      }}
      // A seat that does something can be reached with Tab and opened with
      // Enter or Space, like any button.
      {...(onSeatClick
        ? {
            role: "button",
            tabIndex: 0,
            "aria-label": [name, content?.badge?.label.toLowerCase(), content?.selected ? "selected" : ""].filter(Boolean).join(", "),
            onKeyDown: (e: React.KeyboardEvent<SVGGElement>) => {
              if (e.key !== "Enter" && e.key !== " ") return;
              e.preventDefault();
              const box = e.currentTarget.getBoundingClientRect();
              report(e.currentTarget, box.left + box.width / 2, box.top + box.height / 2);
            },
          }
        : {})}
      className={onSeatClick ? "seat" : undefined}
      style={{ cursor: onSeatClick ? "pointer" : undefined }}
    >
      <rect
        className={`seat-square ${content?.occupied ? "occupied" : ""} ${content?.highlight ? "drop-target" : ""} ${content?.selected ? "batch-selected" : ""}`}
        x={slot.x - rw / 2}
        y={slot.y - rh / 2}
        width={rw}
        height={rh}
        rx={rx}
        transform={rotation ? `rotate(${rotation} ${slot.x} ${slot.y})` : undefined}
      />
      {lines.map((l, i) => {
        const y = cursor + lineHeights[i] / 2;
        cursor += lineHeights[i];
        return (
          <text
            key={i}
            className={l.className}
            x={slot.x}
            y={y}
            dominantBaseline="central"
            style={{ fontSize: l.size }}
          >
            {l.text}
          </text>
        );
      })}
      {content?.occupied && content.selected && (
        <IconGlyph name="check" className="seat-check" x={slot.x - seenW / 2 + 10} y={slot.y - seenH / 2 + 10} size={16} />
      )}
      {content?.occupied && content.badge && (
        <g className={`seat-badge ${content.badge.tone}`}>
          <title>{content.badge.label}</title>
          {content.badge.icon ? (
            <IconGlyph name={content.badge.icon} x={slot.x + seenW / 2 - 9} y={slot.y - seenH / 2 + 9} size={14} />
          ) : (
            <text x={slot.x + seenW / 2 - 8} y={slot.y - seenH / 2 + 9} dominantBaseline="central">
              {content.badge.text}
            </text>
          )}
        </g>
      )}
    </g>
  );
}
