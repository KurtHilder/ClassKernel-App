import { useLayoutEffect, useRef, useState } from "react";

/**
 * Move a row up or down its list: drag it by its handle, or press the up and
 * down arrow keys on the handle (the behaviour buttons and the note sections,
 * in Settings). `onMove(from, to)` runs once a row has somewhere else to be.
 *
 * Reordering uses pointer events rather than native HTML5 drag-and-drop: the
 * latter never fires reliably inside the Tauri WebView (the handle looks
 * grabbable but the row won't move), so we drive it the same way the room
 * layout designer drags desks.
 */
export function useRowReorder<T extends HTMLElement>(onMove: (from: number, to: number) => void) {
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [overIndex, setOverIndex] = useState<number | null>(null);
  // Row elements, kept so a pointer drag can hit-test which row it is over.
  const rowRefs = useRef<Array<T | null>>([]);

  // Where the arrow keys have just put a row. Its handle keeps the focus, for the next press.
  const [pushed, setPushed] = useState<{ to: number } | null>(null);
  useLayoutEffect(() => {
    if (pushed) rowRefs.current[pushed.to]?.querySelector<HTMLElement>(".drag-handle")?.focus();
  }, [pushed]);

  const rowIndexAt = (clientY: number): number => {
    const rows = rowRefs.current;
    for (let i = 0; i < rows.length; i++) {
      const el = rows[i];
      if (el && clientY < el.getBoundingClientRect().top + el.offsetHeight / 2) return i;
    }
    return Math.max(0, rows.length - 1);
  };

  const endDrag = () => {
    if (dragIndex !== null && overIndex !== null && dragIndex !== overIndex) onMove(dragIndex, overIndex);
    setDragIndex(null);
    setOverIndex(null);
  };

  return {
    /** For the row's `ref`. */
    rowRef: (i: number) => (el: T | null) => {
      rowRefs.current[i] = el;
    },
    /** The row being dragged, and the row it would land on. */
    rowClass: (i: number) => `${dragIndex === i ? "dragging" : ""} ${overIndex === i && dragIndex !== i ? "drag-over" : ""}`,
    /** Spread onto the handle, a button in the row. */
    handle: (i: number, name: string) => ({
      className: "drag-handle",
      title: "Drag to reorder",
      "aria-label": `Move ${name}: drag, or use the up and down arrow keys`,
      onKeyDown: (e: React.KeyboardEvent) => {
        const to = i + (e.key === "ArrowUp" ? -1 : e.key === "ArrowDown" ? 1 : 0);
        if (to === i) return;
        e.preventDefault();
        if (!rowRefs.current[to]) return;
        onMove(i, to);
        setPushed({ to });
      },
      onPointerDown: (e: React.PointerEvent) => {
        e.preventDefault();
        e.currentTarget.setPointerCapture(e.pointerId);
        setDragIndex(i);
        setOverIndex(i);
      },
      onPointerMove: (e: React.PointerEvent) => {
        if (dragIndex === null) return;
        setOverIndex(rowIndexAt(e.clientY));
      },
      onPointerUp: endDrag,
      onPointerCancel: endDrag,
    }),
  };
}
