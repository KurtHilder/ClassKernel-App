import { MutableRefObject, ReactNode, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useDismissOnOutside } from "../../hooks/useDismissOnOutside";
import { ROOM_H, ROOM_W, ViewBox, boxRound, seenBox } from "../../lib/room";
import { LineUp, isFixture } from "../../lib/roomGeometry";
import { PASTEL_PRESETS } from "../../lib/tableColours";
import { plainName } from "../../lib/tables";
import { Desk, FrontEdge } from "../../lib/types";
import Icon, { IconName } from "../Icon";
import { LineUpIcon } from "./pictures";
import Stepper from "./Stepper";

/** Text colours: the two that read on any fill, plus a picker for the rest. */
const TEXT_PRESETS: Array<{ name: string; hex: string }> = [
  { name: "Black", hex: "#000000" },
  { name: "White", hex: "#ffffff" },
];

const WAYS: Array<{ how: LineUp; label: string; least: number }> = [
  { how: "neat", label: "Neat rows and columns", least: 3 },
  { how: "row", label: "One row", least: 2 },
  { how: "column", label: "One column", least: 2 },
  { how: "gapsAcross", label: "Same gaps across", least: 3 },
  { how: "gapsDown", label: "Same gaps down", least: 3 },
];

export type BarMenu = "name" | "size" | "lineUp" | "colour";

export interface DeskActions {
  /** Null where it can't be done: a door on a wall doesn't turn. */
  onTurn: (() => void) | null;
  onCopy: () => void;
  onDelete: () => void;
  onResize: (dw: number, dh: number) => void;
  canResize: (dw: number, dh: number) => boolean;
  onLineUp: (how: LineUp) => void;
  canLineUp: (how: LineUp) => boolean;
  onColour: (change: Pick<Partial<Desk>, "color" | "textColor">) => void;
  /** Shows the name while it's typed; `isDone`: keep it. */
  onName: (deskId: string, name: string, isDone: boolean) => void;
}

/** From the picked desks to the bar, and from the bar to its menu. */
const GAP = 10;
/** Kept clear at the edges of the frame. */
const EDGE = 6;

/**
 * What can be done with the picked desks, right under them (or over them, near
 * the bottom), so the hand and the eye stay where the work is.
 */
export default function DeskBar({
  picked,
  name,
  menu,
  onMenu,
  actions,
  isDocked,
  front,
}: {
  picked: Desk[];
  /** What the bar calls them: "Desk 5", "3 desks". */
  name: string;
  menu: BarMenu | null;
  onMenu: (menu: BarMenu | null) => void;
  actions: DeskActions;
  /** At the front of the room rather than by the desks: while more are being picked it mustn't cover the next one. */
  isDocked: boolean;
  front: FrontEdge;
}) {
  const tools = useRef<HTMLDivElement>(null);
  const bar = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const around = boxRound(picked.map(seenBox));
  const boxRef = useRef<ViewBox | null>(around);
  boxRef.current = around;
  /** Close the menu, with the keys back on its button. */
  const close = () => {
    bar.current?.querySelector<HTMLElement>("[aria-expanded=true]")?.focus();
    onMenu(null);
  };
  /** Escape was pressed on the open menu: a name being typed isn't kept. */
  const isLeft = useRef(false);
  useDismissOnOutside(tools, menu !== null, (how) => {
    isLeft.current = how === "escape";
    if (how === "escape") close();
    else onMenu(null);
  });

  const place = () => {
    const frame = tools.current?.closest<HTMLElement>(".room-frame");
    const room = frame?.querySelector("svg.room-canvas")?.getBoundingClientRect();
    const box = boxRef.current;
    if (!frame || !room || !bar.current || !box) return;
    const f = frame.getBoundingClientRect();
    // Layout pixels: the app's own size setting scales everything on the screen.
    const k = f.width / frame.offsetWidth || 1;
    const [W, H] = [frame.offsetWidth, frame.offsetHeight];
    const at = (x: number, y: number) => ({ x: (room.left - f.left + (x / ROOM_W) * room.width) / k, y: (room.top - f.top + (y / ROOM_H) * room.height) / k });
    const [from, to] = [at(box.x, box.y), at(box.x + box.w, box.y + box.h)];
    const { offsetWidth: w, offsetHeight: h } = bar.current;
    // Under them, over them, or if they fill the view, at the foot of it.
    const under = to.y + GAP;
    const over = from.y - GAP - h;
    const foot = H - h - EDGE;
    const y = Math.max(EDGE, isDocked ? (front === "bottom" ? foot : EDGE) : under <= foot ? under : over >= EDGE ? over : foot);
    // Beside the zoom buttons in the corner, not over them.
    const zoom = frame.querySelector<HTMLElement>(".zoom-controls");
    const right = (zoom && y + h > zoom.offsetTop - EDGE && y < zoom.offsetTop + zoom.offsetHeight ? zoom.offsetLeft : W) - EDGE;
    const x = Math.max(EDGE, Math.min(right - w, ((isDocked ? right + EDGE : from.x + to.x) - w) / 2));
    Object.assign(bar.current.style, { left: `${x}px`, top: `${y}px` });
    if (!panel.current) return;
    const { offsetWidth: pw, scrollHeight: ph } = panel.current;
    const [below, above] = [H - y - h - GAP - EDGE, y - GAP - EDGE];
    const isBelow = ph <= below || below >= above;
    const height = Math.min(ph, Math.max(120, isBelow ? below : above));
    Object.assign(panel.current.style, {
      left: `${Math.max(EDGE, Math.min(W - pw - EDGE, x + (w - pw) / 2))}px`,
      top: `${isBelow ? y + h + GAP : y - GAP - height}px`,
      maxHeight: `${height}px`,
    });
  };
  const placeRef = useRef(place);
  placeRef.current = place;
  useLayoutEffect(() => placeRef.current());
  // It goes along when the room is scrolled, zoomed or given another size.
  useEffect(() => {
    const frame = tools.current?.closest<HTMLElement>(".room-frame");
    const viewport = frame?.querySelector(".layout-viewport");
    const room = frame?.querySelector("svg.room-canvas");
    const again = () => placeRef.current();
    viewport?.addEventListener("scroll", again, { passive: true });
    const sizes = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(again);
    if (frame) sizes?.observe(frame);
    if (room) sizes?.observe(room);
    return () => {
      viewport?.removeEventListener("scroll", again);
      sizes?.disconnect();
    };
  }, []);

  if (picked.length === 0) return null;
  const one = picked.length === 1 ? picked[0] : null;
  const toggle = (which: BarMenu) => () => onMenu(menu === which ? null : which);

  return (
    <div ref={tools} className="desk-tools">
      <div
        ref={bar}
        className="desk-bar"
        role="toolbar"
        aria-label={name}
        onKeyDown={(e) => {
          // Shift+Tab goes back to the desk, as Tab came here from it.
          if (e.key !== "Tab" || !e.shiftKey || e.target !== bar.current?.querySelector("button")) return;
          const desk = tools.current?.closest(".room-frame")?.querySelector<SVGGElement>(`.desk[data-desk="${CSS.escape(picked[0].id)}"]`);
          if (!desk) return;
          e.preventDefault();
          desk.focus();
        }}
      >
        {one ? (
          <BarButton icon="edit" label={name} title="Change the name" isOpen={menu === "name"} onClick={toggle("name")} isName />
        ) : (
          <b>{name}</b>
        )}
        {actions.onTurn && <BarButton icon="rotate_right" label="Turn" title="Turn (R)" onClick={actions.onTurn} />}
        <BarButton icon="content_copy" label="Copy" title="Copy (Ctrl+D)" onClick={actions.onCopy} />
        {one ? (
          <BarButton icon="open_in_full" label="Size" title="Size" isOpen={menu === "size"} onClick={toggle("size")} />
        ) : (
          <BarButton icon={<LineUpIcon />} label="Line up" title="Line up" isOpen={menu === "lineUp"} onClick={toggle("lineUp")} />
        )}
        <BarButton icon="palette" label="Colour" title="Colour" isOpen={menu === "colour"} onClick={toggle("colour")} />
        <BarButton icon="delete" label="Delete" title="Delete (Delete)" onClick={actions.onDelete} isDelete />
      </div>
      {menu && (
        <div ref={panel} className="desk-menu" role="group" aria-label={{ name: "Name", size: "Size", lineUp: "Line up", colour: "Colour" }[menu]}>
          {menu === "name" && one && <NameField key={one.id} desk={one} isLeft={isLeft} onName={actions.onName} onClose={close} />}
          {menu === "size" && one && <SizeMenu desk={one} actions={actions} />}
          {menu === "lineUp" &&
            WAYS.filter((w) => picked.length >= w.least).map(({ how, label }) => {
              const can = actions.canLineUp(how);
              return (
                <button
                  key={how}
                  className="text"
                  disabled={!can}
                  title={can ? undefined : "There isn't room for that"}
                  onClick={() => {
                    actions.onLineUp(how);
                    close();
                  }}
                >
                  {label}
                </button>
              );
            })}
          {menu === "colour" && <ColourMenu picked={picked} onColour={actions.onColour} />}
        </div>
      )}
    </div>
  );
}

function BarButton({
  icon,
  label,
  title,
  onClick,
  isOpen,
  isName = false,
  isDelete = false,
}: {
  icon: IconName | ReactNode;
  label: string;
  title: string;
  onClick: () => void;
  isOpen?: boolean;
  isName?: boolean;
  isDelete?: boolean;
}) {
  return (
    <button className={`${isName ? "bar-name" : ""} ${isDelete ? "bar-delete" : ""}`} title={title} aria-label={isName ? `${label}: change the name` : label} aria-expanded={isOpen} onClick={onClick}>
      {typeof icon === "string" ? <Icon name={icon as IconName} size={isName ? 18 : 22} /> : icon}
      <span>{label}</span>
    </button>
  );
}

function NameField({ desk, isLeft, onName, onClose }: { desk: Desk; isLeft: MutableRefObject<boolean>; onName: DeskActions["onName"]; onClose: () => void }) {
  const [text, setText] = useState(desk.label);
  // Kept when the field goes, whichever way: Enter, a tap elsewhere, another page.
  const last = useRef({ text, onName });
  last.current = { text, onName };
  useEffect(() => {
    isLeft.current = false;
    return () => last.current.onName(desk.id, isLeft.current ? desk.label : last.current.text, true);
  }, []);
  const isWords = desk.shape === "label";
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onClose();
      }}
    >
      <label>
        {isWords ? "What it says" : "Name"}
        <input
          autoFocus
          value={text}
          placeholder={plainName(desk)}
          onFocus={(e) => e.currentTarget.select()}
          onChange={(e) => {
            setText(e.target.value);
            onName(desk.id, e.target.value, false);
          }}
        />
      </label>
    </form>
  );
}

function SizeMenu({ desk, actions }: { desk: Desk; actions: DeskActions }) {
  const change = (dw: number, dh: number) => (actions.canResize(dw, dh) ? () => actions.onResize(dw, dh) : null);
  if (isFixture(desk)) return <Stepper label="Length" less="Shorter" more="Longer" onLess={change(-20, -20)} onMore={change(20, 20)} />;
  return (
    <>
      <Stepper label="Width ↔" less="Narrower" more="Wider" onLess={change(-20, 0)} onMore={change(20, 0)} />
      <Stepper label="Depth ↕" less="Less deep" more="Deeper" onLess={change(0, -20)} onMore={change(0, 20)} />
    </>
  );
}

function ColourMenu({ picked, onColour }: { picked: Desk[]; onColour: DeskActions["onColour"] }) {
  /** The one they all have, or null if they differ. */
  const shared = (key: "color" | "textColor") => (picked.every((d) => d[key] === picked[0][key]) ? picked[0][key] : null);
  const row = (key: "color" | "textColor", label: string, presets: typeof TEXT_PRESETS, usual: string) => {
    const now = shared(key);
    const isOwn = !!now && !presets.some((c) => c.hex === now);
    return (
      <>
        <span className="popover-label">{label}</span>
        <div className="swatch-row" role="group" aria-label={label}>
          <button className={`swatch none ${now === "" ? "on" : ""}`} title="No colour" aria-label={`${label}: no colour`} aria-pressed={now === ""} onClick={() => onColour({ [key]: "" })} />
          {presets.map((c) => (
            <button
              key={c.hex}
              className={`swatch ${now === c.hex ? "on" : ""}`}
              style={{ background: c.hex }}
              title={c.name}
              aria-label={`${label}: ${c.name}`}
              aria-pressed={now === c.hex}
              onClick={() => onColour({ [key]: c.hex })}
            />
          ))}
          <input
            type="color"
            className={`swatch ${isOwn ? "on" : ""}`}
            title="Another colour"
            aria-label={`${label}: another colour`}
            value={now || usual}
            onChange={(e) => onColour({ [key]: e.target.value })}
          />
        </div>
      </>
    );
  };
  return (
    <>
      {row("color", "Desk", PASTEL_PRESETS, "#eef2f6")}
      {row("textColor", "Name on it", TEXT_PRESETS, "#5c6b7a")}
    </>
  );
}
