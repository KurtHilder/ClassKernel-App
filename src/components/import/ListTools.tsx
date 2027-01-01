import { useState } from "react";
import { LeftOut } from "../../lib/classList";
import Popover from "../Popover";
import ColumnsDialog from "./ColumnsDialog";

/** About the whole list: what its columns hold, and the lines on it that weren't taken. */
export default function ListTools({ leftOut }: { leftOut: LeftOut[] }) {
  const [isOpen, setOpen] = useState(false);
  return (
    <div className="import-tools">
      <button className="small" onClick={() => setOpen(true)}>
        Columns…
      </button>
      {leftOut.length > 0 && (
        <Popover label={`${leftOut.length} ${leftOut.length === 1 ? "line" : "lines"} left out`} panelClassName="import-left-out">
          <ul>
            {leftOut.map((l, i) => (
              <li key={i}>
                <b>{l.text}</b>
                <small>{[l.where.replace(/^row/, "Row"), l.why].filter(Boolean).join(": ")}</small>
              </li>
            ))}
          </ul>
        </Popover>
      )}
      {isOpen && <ColumnsDialog onClose={() => setOpen(false)} />}
    </div>
  );
}
