import { ReactNode } from "react";
import { FrontEdge, RoomConfig } from "../../lib/types";
import Popover from "../Popover";
import Segmented from "../Segmented";
import Stepper from "./Stepper";

const FRONTS: Array<{ value: FrontEdge; label: string }> = [
  { value: "top", label: "Top" },
  { value: "right", label: "Right" },
  { value: "bottom", label: "Bottom" },
  { value: "left", label: "Left" },
];

type Scale = "seatFontScale" | "deskFontScale" | "labelFontScale";
const SCALES: Array<{ key: Scale; label: string }> = [
  { key: "seatFontScale", label: "Students" },
  { key: "deskFontScale", label: "Desks" },
  { key: "labelFontScale", label: "Labels" },
];
const LEAST = 0.5;
const MOST = 3;

/** What is chosen once for the room, out of the way of the desks. */
export default function RoomOptions({
  config,
  onChange,
  onPart,
  onClear,
  children,
}: {
  config: RoomConfig;
  /** `key`: several quick changes with the same one are one step for Undo. */
  onChange: (change: Partial<RoomConfig>, key?: string) => void;
  /** Choose the part of the room that Seats and Lesson show. */
  onPart: () => void;
  /** Null for a room with nothing in it. */
  onClear: (() => void) | null;
  /** Which classes have this room. */
  children?: (close: () => void) => ReactNode;
}) {
  return (
    <Popover label={<span className="room-words">Room options</span>} ariaLabel="Room options" title="Room options" icon="tune" buttonClassName="room-options" panelClassName="room-options-panel">
      {(close) => (
        <>
          {children?.(close)}
          <h3>Whiteboard, at the front of the room</h3>
          <Segmented label="Front of the room" options={FRONTS} value={config.frontEdge} onChange={(frontEdge) => onChange({ frontEdge })} />
          <h3>Size of the names</h3>
          {SCALES.map(({ key, label }) => {
            const value = config[key];
            const to = (by: number) => onChange({ [key]: Math.round((value + by) * 10) / 10 }, key);
            return (
              <Stepper
                key={key}
                label={label}
                value={`${Math.round(value * 100)}%`}
                less={`Smaller: ${label.toLowerCase()}`}
                more={`Bigger: ${label.toLowerCase()}`}
                onLess={value > LEAST ? () => to(-0.1) : null}
                onMore={value < MOST ? () => to(0.1) : null}
              />
            );
          })}
          <h3>Seats and Lesson show</h3>
          <Segmented
            label="Seats and Lesson show"
            options={[
              { value: "all", label: "All the desks" },
              { value: "part", label: "Part of the room" },
            ]}
            value={config.crop ? "part" : "all"}
            onChange={(what) => {
              if (what === "all") return onChange({ crop: null });
              close();
              onPart();
            }}
          />
          {onClear && (
            <button
              className="text danger"
              onClick={() => {
                close();
                onClear();
              }}
            >
              Start again
            </button>
          )}
        </>
      )}
    </Popover>
  );
}
