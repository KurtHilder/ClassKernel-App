import { ReactNode } from "react";
import { Arrangement, ArrangementKind, SEATS_AT, fitted, mostOf, seatsIn, suggested } from "../../lib/roomArrangements";
import { FrontEdge } from "../../lib/types";
import { ArrangementPicture } from "./pictures";
import SeatCount from "./SeatCount";
import Stepper from "./Stepper";

const WAYS: Array<{ kind: ArrangementKind; label: string }> = [
  { kind: "rows", label: "Rows" },
  { kind: "groups", label: "Groups" },
  { kind: "horseshoe", label: "Horseshoe" },
  { kind: "test", label: "Test: one each" },
];

interface Props {
  arrangement: Arrangement;
  onArrange: (next: Arrangement) => void;
  front: FrontEdge;
  students: number;
}

/** How many rows, and desks and seats in them. */
function Numbers({ arrangement: a, onArrange, front, students }: Props) {
  const most = mostOf(a.seats, front);
  const at = SEATS_AT[a.kind];
  const [desk, desks] = a.kind === "groups" ? ["table", "tables"] : ["desk", "desks"];
  const step = (key: "rows" | "across" | "desks", label: string, what: string) => {
    const go = (by: number) => (a[key] + by < 1 || a[key] + by > most[key] ? null : () => onArrange(fitted({ ...a, [key]: a[key] + by }, front)));
    return <Stepper label={label} value={a[key]} less={`Fewer ${what}`} more={`More ${what}`} onLess={go(-1)} onMore={go(1)} />;
  };
  // Another number of seats at each needs another number of desks: enough for the class again.
  const seat = (by: number) => {
    const seats = at[at.indexOf(a.seats) + by];
    return seats ? () => onArrange(suggested(a.kind, students, front, seats)) : null;
  };
  return (
    <div className="room-numbers">
      {a.kind === "horseshoe" ? (
        step("desks", "Desks", "desks")
      ) : (
        <>
          {step("rows", "Rows", "rows")}
          {step("across", `${desks[0].toUpperCase()}${desks.slice(1)} in a row`, `${desks} in a row`)}
        </>
      )}
      {at.length > 1 && <Stepper label={`Seats at a ${desk}`} value={a.seats} less="Fewer seats" more="More seats" onLess={seat(-1)} onMore={seat(1)} />}
    </div>
  );
}

/** An empty room: how the desks stand, chosen from four ways and shown in the room before they go in. */
export function StartPanel({ children, onPut, onEmpty, ...props }: Props & { children?: ReactNode; onPut: () => void; onEmpty: () => void }) {
  const { arrangement, onArrange, front, students } = props;
  return (
    <section className="room-start" aria-labelledby="room-start-title">
      <h2 id="room-start-title">How are the desks arranged?</h2>
      <div className="room-ways">
        {WAYS.map(({ kind, label }) => (
          <button key={kind} aria-pressed={arrangement.kind === kind} onClick={() => onArrange(suggested(kind, students, front))}>
            <ArrangementPicture kind={kind} />
            {label}
          </button>
        ))}
      </div>
      <Numbers {...props} />
      <SeatCount seats={seatsIn(arrangement)} students={students} live />
      <button className="primary" onClick={onPut}>
        Put these desks in
      </button>
      <div className="room-or" aria-hidden>
        or
      </div>
      {children}
      <button className="text" onClick={onEmpty}>
        Start with an empty room
      </button>
    </section>
  );
}

/** Rows to add to a room that has desks: shown in the space that's left. */
export function RowsPanel({ hasRoom, onPut, onCancel, seats, ...props }: Props & { hasRoom: boolean; seats: number; onPut: () => void; onCancel: () => void }) {
  return (
    <section className="room-side" aria-labelledby="room-rows-title">
      <h2 id="room-rows-title">Rows of desks</h2>
      <Numbers {...props} />
      {hasRoom ? (
        <SeatCount seats={seats + seatsIn(props.arrangement)} students={props.students} live />
      ) : (
        <p role="status">There isn&rsquo;t room for that many beside the desks that are there.</p>
      )}
      <button className="primary" onClick={onPut} disabled={!hasRoom}>
        Put these in
      </button>
      <button onClick={onCancel}>Cancel</button>
    </section>
  );
}
