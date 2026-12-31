import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { DeskShape } from "../../lib/types";
import { ItemPicture, RowsPicture } from "./pictures";
import { slopFor } from "./RoomFloor";

const ITEMS: Array<{ shape: DeskShape; label: string; title: string }> = [
  { shape: "single", label: "Single", title: "A desk for one" },
  { shape: "double", label: "Double", title: "A desk for two" },
  { shape: "group4", label: "Group of 4", title: "A table for four" },
  { shape: "group6", label: "Group of 6", title: "A table for six" },
  { shape: "teacher", label: "Teacher", title: "The teacher's desk" },
  { shape: "door", label: "Door", title: "A door: it goes onto a wall" },
  { shape: "window", label: "Window", title: "A window: it goes onto a wall" },
  { shape: "label", label: "Label", title: "A box with your own words, for anything else in the room" },
];

interface Props {
  onRows: () => void;
  /** Put one in the next free place. */
  onAdd: (shape: DeskShape) => void;
  /** One is being dragged over the page. True while it's over the room, which then shows it. */
  onDrag: (shape: DeskShape, clientX: number, clientY: number) => boolean;
  /** It was let go: false where it can't stay. */
  onDrop: (isKept: boolean) => void;
}

/** What can go into the room, beside it: a tap puts one in a free place, a drag takes it where it's wanted. */
export default function AddColumn({ onRows, onAdd, onDrag, onDrop }: Props) {
  const press = useRef<{ id: number; x: number; y: number; slop: number; isDragging: boolean; isInRoom: boolean } | null>(null);
  /** The picture under the finger until it's over the room. */
  const [ghost, setGhost] = useState<{ shape: DeskShape; x: number; y: number } | null>(null);
  const [isDragging, setDragging] = useState(false);
  /** A drag that ends on its own button isn't also a tap on it. */
  const wasDragged = useRef(false);

  const letGo = (isKept: boolean) => {
    const p = press.current;
    press.current = null;
    setGhost(null);
    setDragging(false);
    if (!p?.isDragging) return;
    wasDragged.current = true;
    onDrop(isKept && p.isInRoom);
  };
  const move = (shape: DeskShape, e: React.PointerEvent<HTMLButtonElement>) => {
    const p = press.current;
    if (!p || e.pointerId !== p.id) return;
    if (!p.isDragging) {
      if (Math.hypot(e.clientX - p.x, e.clientY - p.y) < p.slop) return;
      p.isDragging = true;
      setDragging(true);
    }
    p.isInRoom = onDrag(shape, e.clientX, e.clientY);
    setGhost(p.isInRoom ? null : { shape, x: e.clientX, y: e.clientY });
  };
  // Escape takes it back, wherever the keys are going.
  const latest = useRef(letGo);
  latest.current = letGo;
  useEffect(() => {
    if (!isDragging) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      latest.current(false);
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [isDragging]);

  return (
    <section className="room-side room-add" aria-labelledby="room-add-title">
      <h2 id="room-add-title">Add</h2>
      <p>Tap, or drag into the room</p>
      <div className="room-items">
        <button className="room-item rows" onClick={onRows}>
          <RowsPicture />
          Rows of desks
        </button>
        {ITEMS.map(({ shape, label, title }) => (
          <button
            key={shape}
            className="room-item"
            title={title}
            onPointerDown={(e) => {
              wasDragged.current = false;
              if (e.button !== 0 || press.current) return;
              press.current = { id: e.pointerId, x: e.clientX, y: e.clientY, slop: slopFor(e.pointerType), isDragging: false, isInRoom: false };
              // Its moves come here from the start, however fast they leave the button.
              e.currentTarget.setPointerCapture(e.pointerId);
            }}
            onPointerMove={(e) => move(shape, e)}
            onPointerUp={(e) => {
              if (press.current?.id === e.pointerId) letGo(true);
            }}
            onPointerCancel={(e) => {
              if (press.current?.id === e.pointerId) letGo(false);
            }}
            onClick={() => {
              if (!wasDragged.current) onAdd(shape);
              wasDragged.current = false;
            }}
          >
            <ItemPicture shape={shape} />
            {label}
          </button>
        ))}
      </div>
      {ghost && createPortal(<Ghost {...ghost} />, document.body)}
    </section>
  );
}

/** Follows the finger; its place is given in the app's own pixels, which the size setting scales. */
function Ghost({ shape, x, y }: { shape: DeskShape; x: number; y: number }) {
  const scale = Number(getComputedStyle(document.documentElement).zoom) || 1;
  return (
    <div className="room-ghost" style={{ left: x / scale, top: y / scale }} aria-hidden>
      <ItemPicture shape={shape} />
    </div>
  );
}
